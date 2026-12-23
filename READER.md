# Local reader

Run `npm run reader` and open http://127.0.0.1:4174/. Stop with Ctrl+C. Refresh after a rebuild. The author workspace runs independently with `npm start` at http://127.0.0.1:4173/.

Double-click index.html. Keep usdt-qr.png beside it. The reading text is Bengali in all three interfaces. The separate author-reader.html remains an unencrypted local copy and is included in Git.

## Manual sales

The Bengali price is BDT 150 per volume. Readers send the volume number, name and transaction ID by SMS or WhatsApp. Verify the amount, receiving account and transaction ID against your own payment records before replying privately with the password and reading instructions. Never ask for a PIN or OTP. The site does not verify payments or send messages. USDT payments are closed.

Each volume has its own password. Send only the password for the verified purchase. It opens all available chapters in that volume for the current page session. Reloading, changing language or closing the tab clears access. Readers can re-enter their password without paying again. Empty volumes have no checkout or encrypted text.

## Rebuild the reader

Keep private settings outside version control and outside any deployed directory. Run `python sync-chapters.py` from the book folder after changing those settings or adding chapters. It requires Python and the cryptography package. The script checks for distinct passwords and validates Markdown headings. It rebuilds index.html with fresh salts and nonces per available volume using PBKDF2-HMAC-SHA256 (600,000 iterations) and AES-256-GCM. It leaves the Markdown files and existing author copy untouched.

Test the rebuilt file locally. A new password applies only to that build. Old copies still work with their old passwords. The author reader and Markdown in this repository allow unrestricted reading. Previous Git history already contains plaintext chapters. For a separate reader distribution use only index.html and usdt-qr.png.

