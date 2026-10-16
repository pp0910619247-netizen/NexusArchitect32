@echo off
set PATH=%USERPROFILE%\foundry;%PATH%
anvil --chain-id 31337 --port 8545 --accounts 10 --balance 10000 --host 0.0.0.0