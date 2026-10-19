@echo off
REM Nexus Architect - local mainnet dry-run chain (Polygon mainnet chainId 137).
REM Every deploy script requires chainid 137; this anvil instance satisfies them,
REM so the exact commands used for the real mainnet deploy can be rehearsed here.
REM Anvil accounts are public test keys - never fund them with real POL.
set PATH=%USERPROFILE%\.foundry\bin;%PATH%
anvil --chain-id 137 --port 8545 --accounts 10 --balance 10000 --host 0.0.0.0
