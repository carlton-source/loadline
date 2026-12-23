import { parseAbi } from "viem";

// Encrypted values are bytes32 handles on the wire. Kept in step with contracts/src/Loadline.sol.
export const loadlineAbi = parseAbi([
  "function openLine(bytes32 encLimit, bytes proof)",
  "function ask(address lender, uint48 due, bytes32 encPrincipal, bytes32 encOwed, bytes proof) returns (uint256 id)",
  "function lowerLimit(bytes32 encLimit, bytes proof)",
  "function fund(uint256 id)",
  "function repay(uint256 id, bytes32 encAmount, bytes proof)",
  "function forgive(uint256 id)",
  "function withdrawAsk(uint256 id)",
  "function refreshLimit(address borrower)",
  "function lineOf(address borrower) view returns (bool open, bytes32 limit, bytes32 drawn)",
  "struct Loan { address borrower; uint48 askedAt; uint48 decidedAt; address lender; uint48 due; uint8 status; bytes32 principal; bytes32 owed; bytes32 paidOut; bytes32 outstanding; }",
  "function loanOf(uint256 id) view returns (Loan)",
  "function loanCount() view returns (uint256)",
  "event LoanAsked(uint256 indexed id, address indexed borrower, address indexed lender, uint48 due)",
  "event LoanDecided(uint256 indexed id)",
  "error LineAlreadyOpen()",
  "error NoLine()",
  "error BadLender()",
  "error BadDueDate()",
  "error NotYours()",
  "error WrongStatus()",
]);

/** Zama's test dollar on BSC testnet: a plain ERC-20 anyone can mint, and its encrypted wrapper. */
export const dollarAbi = parseAbi([
  "function mint(address to, uint256 amount)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function wrap(address to, uint256 amount) returns (bytes32)",
  "function setOperator(address operator, uint48 until)",
  "function isOperator(address holder, address spender) view returns (bool)",
  "function confidentialBalanceOf(address account) view returns (bytes32)",
]);

export const USDC_MOCK = "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC";
export const CUSDC_MOCK = "0xbD875FBC6048461f703691793049Da082CeF9e78";
