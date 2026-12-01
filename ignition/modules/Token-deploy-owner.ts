
import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

export default buildModule("KWNcoin", (m) => {
  const token = m.contract("Token", [
    "KWNcoin",
    "KWN",
    100000n * BigInt(1e18)
  ]);

  const newOwner = "0x787d4a2e7cb208ca04d4fc1bc599Fd6633536e38";

  m.call(token, "transferOwnership", [newOwner]);

  return { token };
});
