# Contact Exchange storage and retention

Contact Exchange stores submissions in the existing Cloudflare D1 database. Each contact contains a required name (up to 120 characters), an email (up to 254 characters) or phone number (up to 40 characters), optional company (up to 120 characters), optional message (up to 2,000 characters), consent timestamp, submission timestamp, and read status. A submission-key HMAC prevents a browser retry from creating the same lead twice while the record remains stored.

Only the verified owner session for the matching card can list, search, open, mark, or delete its contacts. Turning Contact Exchange off prevents new submissions and leaves existing records available in the inbox. Deleting a contact removes its application record; there is no soft-delete or archive view.

Contact details remain in D1 until the owner deletes them or the card is deleted. The feature has no automatic contact-retention period, notifications, or marketing workflow. Owners should remove submissions when they no longer need them. Backups and platform-level D1 retention follow the account's Cloudflare configuration.

Submission throttling stores only an HMAC of the Cloudflare connecting address and a fixed ten-minute window. The hash rotates with each window and expires after ten minutes; raw IP addresses and device identifiers are not stored. At most five accepted submissions are allowed per network address per ten-minute window. Expired throttle rows are cleaned in bounded batches during later submissions.

Each accepted contact record is limited to about 2,534 characters of user-entered text (UTF-8 storage size varies) plus D1 row and index overhead. The inbox reads 20 summaries at a time; full message details are fetched only when an owner opens a contact.
