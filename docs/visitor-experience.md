# Visitor experience

The website branch is independent of Quick Resume. Deploy the matching frontend and backend together. The new features use the current MongoDB database and self-hosted fonts. No third-party analytics, paid APIs or new AI calls are required.

## Support and feedback

The contact form stores messages in the private supportmessages collection. The email for replies is optional and visible to the sender. Messages expire after 90 days. In a private backend terminal configured with MONGO_URI, run `node scripts/inbox.js` to view the latest 50. Avoid putting this output in shared build logs.

For automatic notifications, set SUPPORT_GMAIL_APP_PASSWORD on the backend to a Gmail app password for the published mailbox and restart the backend. Do not use the normal account password. Both sender and recipient are fixed to the published address. Verify delivery with a controlled test after deployment. A false forwarded flag means forwarding is unconfirmed. The form acknowledges database receipt, so visitors can still submit during mail outages.

Run `node scripts/inbox.js quotes` to review feedback with explicit permission. Verify authorship and remove any submission containing private details from consideration. Use the exact approved wording, keep the submission ID privately for removal requests, and remove quotes if consent is withdrawn. No comment is published automatically. Do not repurpose support requests.

## Distribution

Open /campus.html for the workshop and four copyable messages. Ask group admins before posting. Use the LinkedIn message with a before-and-after example, the Instagram link in a story sticker and the placement message alongside a specific drive. Keep student resumes out of group chats. No messages are sent automatically.

## Measurement

From the backend, run `npm run conversion:report -- 7` for the last seven IST calendar days including today. Change 7 to a number from 1 through 90. The report compares college, placement, linkedin, instagram, guide and direct. Unknown sources count as direct. Test links with an unsigned browser using /check?utm_source=college.

A visit starts on /, /check or /signup while signed out. Only a successful signup or new Google account advances the same tab to signup. The workspace records the first local PDF download action after signup, including mobile Save PDF and dialog exports. Generating a preview or downloading a guest checklist does not count. This measures download intent, not completion on disk. The counter resets at midnight IST and on logout. Multiple tabs, blocked telemetry, network loss and cross-device use can affect conversion rates. Static guide page views are not counted until someone enters the app. No visitor ID is transmitted.

After deployment verify the static pages serve HTML at their sitemap URLs, then use Search Console to monitor indexing and search traffic. No rankings, signups or downloads are guaranteed.
