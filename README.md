# Emevine Signal Bot (PWA)

- React app (index.html, app.js, engine.js). Prices: Deriv public WebSocket, no key.
- Signals use closed candles only. REVERSAL: CRT sweep + momentum, score 75+. TREND: trend score of 5+ (80%+).
- Confidence is a rule score, not a tested win rate. Demo-trade first.

## Deploy
1. Push these files to GitHub and import the repo in Netlify (drag and drop will not run the server bot).
2. In Netlify environment variables add USER1, PASS1, USER2, PASS2 (long, unique passwords), then redeploy.

Paper trading only. TP $1, no stop loss, max 10 open, 0.01 lot, $0.30 assumed spread.
