---
"@ledgerhq/types-live": minor
"@ledgerhq/zcash-shielded": minor
"@ledgerhq/coin-bitcoin": minor
---

- Add support for ZCash shielded sync to coin-bitcoin module
- All constants exported by zcash-shielded are prefixed with ZCASH\_
- ZCash syncShielded method returns a list of transactions, and does not return the accumulated balance.
- Updated operation type SHIELDED_TX_INTERNAL to SHIELDED_TX_ORCHARD_INTERNAL
