// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {externalEuint64, euint64} from "encrypted-types/EncryptedTypes.sol";
import {Vm} from "forge-std/Vm.sol";
import {FhevmHCUMeter} from "@fhevm/forge/IFhevm.sol";
import {TestFhevm} from "@fhevm/forge/TestFhevm.sol";
import {TypedValue} from "@fhevm/forge/TypedValue.sol";
import {EncryptedInput, LibEncryptedInput} from "@fhevm/forge/LibEncryptedInput.sol";
import {Loadline} from "../src/Loadline.sol";
import {TestDollar} from "./TestDollar.sol";

contract LoadlineTest is TestFhevm {
    using LibEncryptedInput for EncryptedInput;

    uint8 internal constant EUINT64 = 5;

    Loadline internal book;
    TestDollar internal usd;
    address internal borrower = makeAddr("borrower");
    address internal outsider = makeAddr("outsider");
    string[3] internal names = ["ada", "ben", "cy"];
    address[3] internal lenders;
    uint48 internal due;

    function setUp() public override {
        super.setUp();
        usd = new TestDollar();
        book = new Loadline(usd);
        due = uint48(block.timestamp + 30 days);
        vm.prank(borrower);
        usd.setOperator(address(book), type(uint48).max);
        for (uint256 i; i < 3; ++i) {
            lenders[i] = makeAddr(names[i]);
            usd.mint(lenders[i], 1000);
            vm.prank(lenders[i]);
            usd.setOperator(address(book), type(uint48).max);
        }
    }

    // --- helpers ---

    function _open(uint64 limit) internal {
        (externalEuint64 v, bytes memory p) = encryptUint64(limit, address(book), borrower);
        vm.prank(borrower);
        book.openLine(v, p);
    }

    function _ask(uint256 i, uint64 principal, uint64 owed) internal returns (uint256) {
        (externalEuint64 a, externalEuint64 b, bytes memory p) = _pair(principal, owed);
        vm.prank(borrower);
        return book.ask(lenders[i], due, a, b, p);
    }

    function _pair(uint64 x, uint64 y) internal returns (externalEuint64, externalEuint64, bytes memory) {
        EncryptedInput memory e = encryptValues(TypedValue(EUINT64, x), TypedValue(EUINT64, y), address(book), borrower);
        return (e.externalEuint64At(0), e.externalEuint64At(1), e.inputProof());
    }

    function _lend(uint256 i, uint64 principal, uint64 owed) internal returns (uint256 id) {
        id = _ask(i, principal, owed);
        vm.prank(lenders[i]);
        book.fund(id);
    }

    function _drawn() internal returns (uint64) {
        (,, euint64 d) = book.lineOf(borrower);
        return decrypt(d, address(book), "borrower");
    }

    function _owedTo(uint256 i, uint256 id) internal returns (uint64) {
        return decrypt(book.loanOf(id).outstanding, address(book), names[i]);
    }

    function _cash(address who, string memory label) internal returns (uint64) {
        return decrypt(usd.confidentialBalanceOf(who), address(usd), label);
    }

    // --- the claim ---

    function test_thirdLoanPastTheLimitPaysZero() public {
        _open(100);
        uint256 a = _lend(0, 50, 50);
        uint256 b = _lend(1, 40, 40);
        uint256 c = _lend(2, 50, 50);
        assertEq(_owedTo(0, a), 50);
        assertEq(_owedTo(1, b), 40);
        assertEq(_owedTo(2, c), 0);
        assertEq(_drawn(), 90);
        assertEq(_cash(borrower, "borrower"), 90);
        assertEq(_cash(lenders[2], "cy"), 1000);
    }

    /// Same history, same request; only the hidden limit differs. Everything public must match.
    function test_aRefusalLooksLikeAnApprovalFromOutside() public {
        uint256 start = vm.snapshotState();
        (bytes32 fundedTrace, uint64 funded) = _publicTrace(100);
        vm.revertToState(start);
        (bytes32 refusedTrace, uint64 refused) = _publicTrace(99);
        assertEq(funded, 60);
        assertEq(refused, 0);
        assertEq(fundedTrace, refusedTrace);
    }

    /// Hashes who emitted what (address, event, topic count, data length) and the public status.
    function _publicTrace(uint64 limit) internal returns (bytes32 trace, uint64 owed) {
        _open(limit);
        _lend(0, 40, 40);
        uint256 id = _ask(1, 60, 60);
        vm.recordLogs();
        vm.prank(lenders[1]);
        book.fund(id);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        for (uint256 i; i < logs.length; ++i) {
            trace = keccak256(
                abi.encode(trace, logs[i].emitter, logs[i].topics[0], logs[i].topics.length, logs[i].data.length)
            );
        }
        trace = keccak256(abi.encode(trace, book.loanOf(id).status));
        owed = _owedTo(1, id);
    }

    function test_exactFitIsFunded() public {
        _open(100);
        assertEq(_owedTo(0, _lend(0, 95, 100)), 100);
        assertEq(_owedTo(1, _lend(1, 1, 1)), 0);
    }

    /// Both a refused loan and a repaid one owe zero. What was paid out tells them apart.
    function test_paidOutTellsARefusalFromARepaidLoan() public {
        _open(100);
        usd.mint(borrower, 500);
        uint256 a = _lend(0, 90, 100);
        uint256 b = _lend(1, 40, 40);
        _repay(a, 100);
        assertEq(_owedTo(0, a), 0);
        assertEq(_owedTo(1, b), 0);
        assertEq(this.read(book.loanOf(a).paidOut, "ada"), 90);
        assertEq(this.read(book.loanOf(b).paidOut, "ben"), 0);
        assertEq(this.read(book.loanOf(b).paidOut, "borrower"), 0);
    }

    function test_loansRecordWhenTheyWereAskedAndDecided() public {
        _open(100);
        uint256 asked = vm.getBlockTimestamp();
        uint256 id = _ask(0, 50, 50);
        assertEq(book.loanOf(id).askedAt, asked);
        assertEq(book.loanOf(id).decidedAt, 0);
        vm.warp(asked + 1 hours);
        vm.prank(lenders[0]);
        book.fund(id);
        assertEq(book.loanOf(id).decidedAt, asked + 1 hours);
    }

    function test_feeCountsTowardTheLimit() public {
        _open(100);
        uint256 id = _lend(0, 100, 101);
        assertEq(_owedTo(0, id), 0);
        assertEq(_cash(borrower, "borrower"), 0);
    }

    // --- who can read what ---

    function test_noLenderCanReadTheTotalOrAnotherLoan() public {
        _open(100);
        Loadline.Loan memory adas = book.loanOf(_lend(0, 50, 50));
        Loadline.Loan memory bens = book.loanOf(_lend(1, 40, 40));
        (, euint64 limit, euint64 drawn) = book.lineOf(borrower);
        // Readable by the people it belongs to, so the refusals below are about permission.
        assertEq(this.read(limit, "ada"), 100);
        assertEq(this.read(adas.outstanding, "ada"), 50);
        assertEq(this.read(adas.paidOut, "ada"), 50);
        assertEq(this.read(bens.outstanding, "ben"), 40);
        assertEq(this.read(drawn, "borrower"), 90);
        for (uint256 i; i < 3; ++i) {
            _refused(drawn, names[i]);
        }
        _refused(adas.outstanding, "ben");
        _refused(adas.principal, "ben");
        _refused(adas.owed, "ben");
        _refused(adas.paidOut, "ben");
        _refused(adas.paidOut, "outsider");
        _refused(limit, "outsider");
        _refused(adas.outstanding, "outsider");
    }

    function _refused(euint64 h, string memory who) internal {
        vm.expectRevert();
        this.read(h, who);
    }

    /// Zama's published limits: 20M per transaction, 5M in sequence.
    function test_fundingFitsZamasComputeLimits() public {
        _open(100);
        _lend(0, 40, 40);
        uint256 id = _ask(1, 60, 60);
        resetHCU();
        vm.prank(lenders[1]);
        book.fund(id);
        FhevmHCUMeter memory m = lastHCU();
        assertLt(m.transaction, 20_000_000 / 4);
        assertLt(m.maxHandle, 5_000_000 / 2);
    }

    function test_totalStaysHiddenFromLendersAfterEveryAction() public {
        _open(100);
        uint256 a = _lend(0, 50, 50);
        uint256 b = _lend(1, 40, 40);
        _hidden();
        _repay(a, 10);
        _hidden();
        vm.prank(lenders[1]);
        book.forgive(b);
        _hidden();
    }

    function _hidden() internal {
        (,, euint64 drawn) = book.lineOf(borrower);
        for (uint256 i; i < 3; ++i) {
            vm.expectRevert();
            this.read(drawn, names[i]);
        }
    }

    function read(euint64 h, string memory who) external returns (uint64) {
        return decrypt(h, address(book), who);
    }

    // --- repay, forgive ---

    function test_repayingFreesRoomAndNeverTakesTooMuch() public {
        _open(100);
        uint256 a = _lend(0, 90, 100);
        usd.mint(borrower, 500);
        _repay(a, 400);
        assertEq(_owedTo(0, a), 0);
        assertEq(_drawn(), 0);
        assertEq(_cash(lenders[0], "ada"), 1010);
        assertEq(_owedTo(1, _lend(1, 100, 100)), 100);
    }

    function test_repayWithoutTheMoneyChangesNothing() public {
        _open(100);
        uint256 a = _lend(0, 50, 60);
        _repay(a, 60);
        assertEq(_owedTo(0, a), 60);
        assertEq(_drawn(), 60);
    }

    function test_forgiveFreesRoomOnce() public {
        _open(100);
        uint256 a = _lend(0, 60, 60);
        vm.startPrank(lenders[0]);
        book.forgive(a);
        vm.expectRevert(Loadline.WrongStatus.selector);
        book.forgive(a);
        vm.stopPrank();
        assertEq(_drawn(), 0);
    }

    function _repay(uint256 id, uint64 amount) internal {
        (externalEuint64 v, bytes memory p) = encryptUint64(amount, address(book), borrower);
        vm.prank(borrower);
        book.repay(id, v, p);
    }

    // --- attacks ---

    function test_lenderWithoutTheMoneyBooksNoDebt() public {
        _open(5000);
        uint256 id = _lend(0, 2000, 2000);
        assertEq(_owedTo(0, id), 0);
        assertEq(_drawn(), 0);
    }

    function test_hugeAmountsCannotWrapTheTotal() public {
        _open(100);
        _lend(0, 50, 50);
        assertEq(_owedTo(1, _lend(1, 10, type(uint64).max)), 0);
        assertEq(_owedTo(1, _lend(1, 10, type(uint64).max - 49)), 0);
        assertEq(_drawn(), 50);
    }

    function test_owingLessThanReceivedIsRefused() public {
        _open(100);
        assertEq(_owedTo(0, _lend(0, 90, 1)), 0);
        assertEq(_cash(borrower, "borrower"), 0);
    }

    function test_limitCannotBeRaisedOrReopened() public {
        _open(100);
        _lower(500);
        assertEq(_owedTo(0, _lend(0, 101, 101)), 0);
        _lower(40);
        assertEq(_owedTo(0, _lend(0, 41, 41)), 0);
        (externalEuint64 v, bytes memory p) = encryptUint64(900, address(book), borrower);
        vm.prank(borrower);
        vm.expectRevert(Loadline.LineAlreadyOpen.selector);
        book.openLine(v, p);
    }

    function test_loweringBelowTheDebtBlocksNewLoans() public {
        _open(100);
        _lend(0, 80, 80);
        _lower(50);
        assertEq(_owedTo(1, _lend(1, 1, 1)), 0);
        (, euint64 limit,) = book.lineOf(borrower);
        vm.expectRevert();
        this.read(limit, "ada");
        vm.prank(lenders[0]);
        book.refreshLimit(borrower);
        assertEq(this.read(limit, "ada"), 50);
    }

    function _lower(uint64 to) internal {
        (externalEuint64 v, bytes memory p) = encryptUint64(to, address(book), borrower);
        vm.prank(borrower);
        book.lowerLimit(v, p);
    }

    function test_onlyTheRightPersonCanAct() public {
        _open(100);
        uint256 id = _ask(0, 50, 50);
        vm.startPrank(lenders[1]);
        vm.expectRevert(Loadline.NotYours.selector);
        book.fund(id);
        vm.expectRevert(Loadline.NotYours.selector);
        book.withdrawAsk(id);
        vm.expectRevert(Loadline.NotYours.selector);
        book.forgive(id);
        vm.expectRevert(Loadline.NotYours.selector);
        book.refreshLimit(borrower);
        vm.stopPrank();
        vm.prank(lenders[0]);
        book.withdrawAsk(id);
        vm.prank(lenders[0]);
        vm.expectRevert(Loadline.WrongStatus.selector);
        book.fund(id);
    }

    function test_aLoanIsDecidedOnceAndBeforeItIsDue() public {
        _open(100);
        uint256 a = _lend(0, 10, 10);
        vm.prank(lenders[0]);
        vm.expectRevert(Loadline.WrongStatus.selector);
        book.fund(a);
        uint256 b = _ask(1, 10, 10);
        vm.warp(due);
        vm.prank(lenders[1]);
        vm.expectRevert(Loadline.BadDueDate.selector);
        book.fund(b);
    }

    // --- the total always equals the open loans, and never passes the limit ---

    /// forge-config: default.fuzz.runs = 40
    function testFuzz_totalMatchesOpenLoans(uint64 seed) public {
        _open(1000);
        usd.mint(borrower, 3000);
        uint256[8] memory ids;
        for (uint256 i; i < 8; ++i) {
            uint256 r = uint256(keccak256(abi.encode(seed, i)));
            // forge-lint: disable-next-line(unsafe-typecast)
            uint64 amount = uint64(r % 700);
            ids[i] = _lend(i % 3, amount, amount + 5);
            if (r >> 64 & 3 == 0) _repay(ids[i], amount / 2);
            if (r >> 96 & 7 == 0) {
                vm.prank(lenders[i % 3]);
                book.forgive(ids[i]);
            }
        }
        uint64 sum;
        for (uint256 i; i < 8; ++i) {
            sum += _owedTo(i % 3, ids[i]);
        }
        uint64 drawn = _drawn();
        assertEq(drawn, sum);
        assertLe(drawn, 1000);
    }
}
