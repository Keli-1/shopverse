# Shopverse — Multi-vendor marketplace

![Screenshot](docs/screenshot.webp)

Independent sellers open stores and list products; shoppers browse, review and check out once across stores.

**Live demo:** https://keli-shopverse.onrender.com *(free hosting: the first visit after a quiet spell can take up to a minute to wake up, and demo data resets then)*

## Features
- Stores, products, categories, search, sorting, price filters
- Cart and checkout with Paystack (card / mobile money) or pay on delivery
- Seller hub: manage stores and stock, update order status
- Reviews limited to verified buyers; cancelled orders restock automatically

## Demo accounts
Password for all: `password` (there are one-click buttons on the login page)

| Role | Email |
|------|-------|
| Buyer | buyer@shopverse.test |
| Seller | seller@shopverse.test |

## Tech
- **Back end:** Node.js 22 with zero npm dependencies: a custom HTTP router, built-in `node:sqlite` database, scrypt password hashing, HMAC-signed tokens, role and ownership checks on every route
- **Front end:** vanilla JavaScript single-page app with hash routing and escaped HTML templates
- **Payments:** Paystack, initialised and verified server-side, with webhook signature checks and amount verification

## Run locally
```bash
node server.js          # http://localhost:3001
```
Requires Node.js 22.5+. The database (`data/app.db`) is created and filled with demo data on first start.

### Paystack
Copy `.env.example` to `.env` and add your `PAYSTACK_SECRET_KEY` / `PAYSTACK_PUBLIC_KEY` (test keys start with `sk_test_` / `pk_test_`). Never commit `.env`.

## Credits
Original code by [Ernest Kekeli Wemegah](https://keli-1.github.io), inspired by the features of MERN Marketplace. Photos from [Unsplash](https://unsplash.com).
