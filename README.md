# SubastaHub — demo

Multi-vendor marketplace with real-time auctions and USDT (Binance Pay) payments.
Live demo: https://anirudhatalmale6-alt.github.io/auction-marketplace-demo/

Demo rules engine: `src/store.js` (bid holds, outbid release, auto-close + winner, escrow, commission, 5% withdrawal fee).
In this demo the engine runs in the browser and syncs between tabs; in the real build it runs in Node.js + PostgreSQL and pushes updates over WebSockets.
