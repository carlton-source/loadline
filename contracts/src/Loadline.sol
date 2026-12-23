// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";

/// @title Loadline: one encrypted debt limit, shared by every lender to a borrower.
/// @notice A loan that would take the borrower past the limit pays out an encrypted zero. The
/// lender sees only their own loan. Nobody but the borrower can decrypt the running total.
/// @dev A refused loan must not revert: a revert would publish the refusal.
/// The limit counts only loans made through this contract, and one address has one line.
contract Loadline is ZamaMultiChainConfig {
    enum Status {
        None,
        Asked,
        Decided,
        Closed
    }

    struct Line {
        bool open;
        euint64 limit;
        euint64 drawn;
    }

    struct Loan {
        address borrower;
        uint48 askedAt;
        uint48 decidedAt;
        address lender;
        uint48 due;
        Status status;
        euint64 principal; // what the lender sends
        euint64 owed; // what the borrower asked to pay back, fee included
        euint64 paidOut; // what the borrower received: the principal, or zero if refused
        euint64 outstanding; // what is still owed
    }

    IERC7984 public immutable TOKEN;
    uint256 public loanCount;

    mapping(address borrower => Line) private _lines;
    mapping(uint256 id => Loan) private _loans;
    mapping(address borrower => mapping(address lender => bool)) public isCounterparty;

    event LineOpened(address indexed borrower);
    event LimitLowered(address indexed borrower);
    event LoanAsked(uint256 indexed id, address indexed borrower, address indexed lender, uint48 due);
    /// @dev Emitted whether or not the loan fit. The outcome is only in the encrypted amounts.
    event LoanDecided(uint256 indexed id);
    event LoanWithdrawn(uint256 indexed id);
    event Repaid(uint256 indexed id);
    event Forgiven(uint256 indexed id);

    error LineAlreadyOpen();
    error NoLine();
    error BadLender();
    error BadDueDate();
    error NotYours();
    error WrongStatus();

    constructor(IERC7984 token) {
        TOKEN = token;
    }

    // --- Borrower ---------------------------------------------------------------------------

    /// @notice Set your debt limit. One line per address, and the limit can never be raised.
    function openLine(externalEuint64 encLimit, bytes calldata proof) external {
        Line storage line = _lines[msg.sender];
        if (line.open) revert LineAlreadyOpen();
        line.open = true;
        _setLimit(line, msg.sender, FHE.fromExternal(encLimit, proof));
        _setDrawn(line, msg.sender, FHE.asEuint64(0));
        emit LineOpened(msg.sender);
    }

    /// @notice Lower your limit. A higher number leaves it unchanged.
    function lowerLimit(externalEuint64 encLimit, bytes calldata proof) external {
        Line storage line = _openLineOf(msg.sender);
        _setLimit(line, msg.sender, FHE.min(line.limit, FHE.fromExternal(encLimit, proof)));
        emit LimitLowered(msg.sender);
    }

    /// @notice Ask one lender for a loan. Only that lender can decrypt the terms and your limit.
    function ask(
        address lender,
        uint48 due,
        externalEuint64 encPrincipal,
        externalEuint64 encOwed,
        bytes calldata proof
    ) external returns (uint256 id) {
        Line storage line = _openLineOf(msg.sender);
        if (lender == address(0) || lender == msg.sender) revert BadLender();
        if (due <= block.timestamp) revert BadDueDate();

        id = ++loanCount;
        Loan storage loan = _loans[id];
        loan.borrower = msg.sender;
        loan.askedAt = _now();
        loan.lender = lender;
        loan.due = due;
        loan.status = Status.Asked;
        loan.principal = _share(FHE.fromExternal(encPrincipal, proof), msg.sender, lender);
        loan.owed = _share(FHE.fromExternal(encOwed, proof), msg.sender, lender);

        isCounterparty[msg.sender][lender] = true;
        FHE.allow(line.limit, lender);
        emit LoanAsked(id, msg.sender, lender, due);
    }

    /// @notice Pay back a loan. Anything above what is outstanding is not taken.
    function repay(uint256 id, externalEuint64 encAmount, bytes calldata proof) external {
        Loan storage loan = _loans[id];
        if (msg.sender != loan.borrower) revert NotYours();
        if (loan.status != Status.Decided) revert WrongStatus();

        euint64 amount = FHE.min(FHE.fromExternal(encAmount, proof), loan.outstanding);
        euint64 paid = _move(loan.borrower, loan.lender, amount);
        loan.outstanding = _share(FHE.sub(loan.outstanding, paid), loan.borrower, loan.lender);
        Line storage line = _lines[loan.borrower];
        _setDrawn(line, loan.borrower, FHE.sub(line.drawn, paid));
        emit Repaid(id);
    }

    // --- Lender -----------------------------------------------------------------------------

    /// @notice Fund a loan you were asked for. It pays out in full, or pays out zero.
    /// @dev Zero means one of three things: it did not fit the limit, the lender's balance was too
    /// small, or the borrower asked to pay back less than they would receive.
    function fund(uint256 id) external {
        Loan storage loan = _loans[id];
        if (msg.sender != loan.lender) revert NotYours();
        if (loan.status != Status.Asked) revert WrongStatus();
        if (loan.due <= block.timestamp) revert BadDueDate();
        loan.status = Status.Decided;
        loan.decidedAt = _now();

        Line storage line = _lines[loan.borrower];
        euint64 next = FHE.add(line.drawn, loan.owed);
        ebool fits = FHE.and(FHE.le(next, line.limit), FHE.ge(next, line.drawn)); // second: no overflow
        fits = FHE.and(fits, FHE.ge(loan.owed, loan.principal));

        euint64 sent = _move(loan.lender, loan.borrower, FHE.select(fits, loan.principal, FHE.asEuint64(0)));
        // The token sends all or nothing, so a short balance also books no debt.
        ebool funded = FHE.and(fits, FHE.eq(sent, loan.principal));
        euint64 booked = FHE.select(funded, loan.owed, FHE.asEuint64(0));

        loan.paidOut = _share(sent, loan.borrower, loan.lender);
        loan.outstanding = _share(booked, loan.borrower, loan.lender);
        _setDrawn(line, loan.borrower, FHE.add(line.drawn, booked));
        emit LoanDecided(id);
    }

    /// @notice Write off what is left of your loan and free that room under the limit.
    function forgive(uint256 id) external {
        Loan storage loan = _loans[id];
        if (msg.sender != loan.lender) revert NotYours();
        if (loan.status != Status.Decided) revert WrongStatus();
        loan.status = Status.Closed;

        Line storage line = _lines[loan.borrower];
        _setDrawn(line, loan.borrower, FHE.sub(line.drawn, loan.outstanding));
        loan.outstanding = _share(FHE.asEuint64(0), loan.borrower, loan.lender);
        emit Forgiven(id);
    }

    /// @notice Get access to the borrower's current limit after they lowered it.
    function refreshLimit(address borrower) external {
        if (!isCounterparty[borrower][msg.sender]) revert NotYours();
        FHE.allow(_lines[borrower].limit, msg.sender);
    }

    /// @notice Withdraw a request before it is decided. Either side can.
    function withdrawAsk(uint256 id) external {
        Loan storage loan = _loans[id];
        if (msg.sender != loan.borrower && msg.sender != loan.lender) revert NotYours();
        if (loan.status != Status.Asked) revert WrongStatus();
        loan.status = Status.Closed;
        emit LoanWithdrawn(id);
    }

    // --- Views (encrypted values are handles; decrypting them needs permission) --------------

    function lineOf(address borrower) external view returns (bool open, euint64 limit, euint64 drawn) {
        Line storage line = _lines[borrower];
        return (line.open, line.limit, line.drawn);
    }

    function loanOf(uint256 id) external view returns (Loan memory) {
        return _loans[id];
    }

    // --- Internals --------------------------------------------------------------------------

    function _now() private view returns (uint48) {
        // casting to 'uint48' is safe because a timestamp fits for millions of years
        // forge-lint: disable-next-line(unsafe-typecast)
        return uint48(block.timestamp);
    }

    function _openLineOf(address borrower) private view returns (Line storage line) {
        line = _lines[borrower];
        if (!line.open) revert NoLine();
    }

    function _setLimit(Line storage line, address borrower, euint64 value) private {
        line.limit = value;
        FHE.allowThis(value);
        FHE.allow(value, borrower);
    }

    /// @dev The total is readable by the borrower only. Never allow it to a lender.
    function _setDrawn(Line storage line, address borrower, euint64 value) private {
        line.drawn = value;
        FHE.allowThis(value);
        FHE.allow(value, borrower);
    }

    function _share(euint64 value, address borrower, address lender) private returns (euint64) {
        FHE.allowThis(value);
        FHE.allow(value, borrower);
        FHE.allow(value, lender);
        return value;
    }

    function _move(address from, address to, euint64 amount) private returns (euint64) {
        FHE.allowTransient(amount, address(TOKEN));
        return TOKEN.confidentialTransferFrom(from, to, amount);
    }
}
