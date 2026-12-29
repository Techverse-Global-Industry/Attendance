# Staff attendance

Next.js (React) app for Vercel with a Neon Postgres database.

## Put it online

1. Push this folder to a GitHub repository and import it in Vercel.
2. In Vercel, add the environment variable `DATABASE_URL` with the value from `.env.local`. Never commit that file.
3. Deploy. The phone camera and location only work on the `https://` address.

## First use

1. Log in as `admin` and change the password on the **Staff** page.
2. Add the staff member with their work days and hours.
3. Go to each building with a phone, open **Buildings & QR**, tap **I am in the building: use my position**, and save. Scanning is off until this is done.
4. Print the IN and OUT pages and put them on the wall.

To replace the paper, use **Change the codes**. The old paper stops working at once.

## Rules

- One IN and one OUT per day, in Cotonou time.
- The phone must be within the allowed distance of the building (150 m by default).
- Position comes from the phone, so someone using a fake-GPS app could get past the check.

## Commands

- `npm run dev`: run on this computer (uses the database in `.env.local`)
- `npm test`: test the time, distance and summary rules
- `npm run db:setup`: create the tables and first admin in a new database
