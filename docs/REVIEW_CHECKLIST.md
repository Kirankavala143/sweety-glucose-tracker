# Review before any submission

This AI-assisted starting implementation must be understood, independently tested and adapted by the applicant. Do not present it as independently authored.

## Manual verification using real local PostgreSQL

1. Register a demo account with a unique email and sign out/sign back in.
2. Check invalid password and duplicate email show errors.
3. Add 100, 120, 135 and 110 to the four respective slots for one date.
4. Verify highest 135, lowest 100, average 116.3, count 4.
5. Try duplicate slot, blank, 39, 601, 99.5 and future date. All should fail.
6. Edit one value, then delete one. Verify the report updates and the deleted slot can be re-added.
7. Use another account: its reports should be empty, and it cannot read, edit or delete the first account's records.
8. Create demo records across two months. Check daily covers the date only, month-to-date starts on day one, previous month includes the entire prior month, including January/year rollover.
9. Open the browser mobile device emulator; test menus, date select, form, edit, delete and report tabs.
10. Run `npm test` and `npm run build`, record your results. Use your own actual screenshots/recording after verifying your app.

## Interview discussion

Be able to explain these in your own words, and change the code without help:
- Why bcrypt is different from encoding or encryption, and what JWT verifies.
- Why user ID comes from the token, not the client body.
- How parameterized SQL avoids injection; how the composite UNIQUE key enforces one reading per slot.
- Why the allowed slot constraint makes a fifth reading impossible, including simultaneous writes.
- How the selected date determines monthly boundaries, including leap years.
- Where UI errors come from and why backend validation cannot rely on HTML input constraints.
- How the PostgreSQL query computes average; why empty report values are null instead of zero.
- How you would improve the session and deployment security.

## Publishing (only after your own review)

Create a repository yourself. Use honest commits as you actually review and change each feature; never fabricate or backdate history. Keep the AI-assistance disclosure and add your own genuine notes and verification results. Check the staged files for .env, node_modules, dist, local logs or private data. Publish the final repo only if you are satisfied with the result and the employer's assessment rules allow its use. Capture a 2–3 minute demo with synthetic readings; submit yourself by the indicated deadline if appropriate. No email or repository was submitted by the assistant.
