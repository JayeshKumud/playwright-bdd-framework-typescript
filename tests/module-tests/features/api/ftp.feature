@api @ftp @Sequential
Feature: FTP load test
  Sends every file of a folder to the FTP server in parallel sets, each over its own connection.
  Skipped unless FTP_ENABLED=true: FTP_ENABLED=true npm run bdd:test:ftp
  (FTP_HOST, FTP_USERNAME, FTP_PASSWORD and FTP_REMOTE_DIR give the server; see docs/ftp.md).

  @PRGBATR-1021
  Scenario: Send the load test files as configured
    When I upload the FTP load test files
    Then all FTP uploads succeeded

  @PRGBATR-1022
  Scenario: Send a folder in 8 parallel sets
    When I upload all files from "testdata/ftp-load" to FTP in 8 parallel sets
    Then all FTP uploads succeeded
