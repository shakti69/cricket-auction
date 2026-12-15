# Pitchside Cricket Auction Studio

Pitchside pairs an auctioneer control room with a separate full-screen broadcast. The demo includes fictional player profiles, example statistics, eight franchises and editable purse rules. The first player portrait was generated for this application.

## Run locally

Use Node.js 24 or newer. Run `npm start` and open http://127.0.0.1:4178. The local server binds to loopback and grants the local operator administrative access. Open Presentation in another window and move it to an extended display. Use `PORT` to select another local port.

Local state is stored in `.local/auction.db`; uploaded media is stored in `.local/media`. Stop the local server before copying this directory for a complete local backup. Restore the directory with the server stopped. For a single tournament use Backup & restore. Tournament backups reference uploaded media, so retain the media store.

## Deploy

The private Sites deployment authenticates visitors through the platform. Open the Site as the owner before adding other users. The first authenticated visitor to the private deployment initializes the organizer role. The hosted application expects D1 binding `DB` and object-storage binding `BUCKET`. The deployment archive includes the schema migration from `drizzle/`. Never expose the local development server as a public administrator endpoint.

Run `npm test` for engine and API tests and `npm run build` to compile the Worker. The Worker serves the bundled front end, validates commands on the server, checks revision numbers and commits the new tournament state with an audit entry in a single database transaction. Hosted viewers use WebSocket revision checks with HTTP polling fallback. The local server uses HTTP polling. Published private Sites require an authorized ChatGPT session on the presentation computer.

## Auction day

1. Rehearse in the demo tournament. Open Presentation and verify legibility on the actual projector.
2. Create a tournament, configure squad limits and price increments, then register franchises and players. Check purse values, player photographs and auction sets.
3. Reveal a player and start bidding. Choose the franchise, verify its bid and submit. Confirm Sold only after the winner and price are correct. Use Unsold to retain a player for a later round.
4. Review squads and remaining budgets after sales. Keep the result on screen until the auctioneer reveals the next player.
5. Export final results and save a backup. If the network drops, reconnect and check the latest bid history before repeating any command.
