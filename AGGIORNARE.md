# Come pubblicare un aggiornamento

A ogni modifica aumentare **insieme** questi tre numeri, così l'app sul telefono si aggiorna da sola:

1. `version.txt` (es. `1` → `2`)
2. `APP_VERSION` in `app.js`
3. `CACHE` in `sw.js` (es. `citpro-v1` → `citpro-v2`)

Le memorie della PRO usano nomi propri (`citpro.data.v1`, `citpro.where`, `citpro.me`, database `cantiere-pro`, cache `citpro-…`): non toccano quelli di Cantiere in Tasca (`cit.…`) né dell'app "Agenda Idraulico", anche se stanno sullo stesso dominio.
