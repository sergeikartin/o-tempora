---
status: superseded
superseded-by: 0005-people-sourced-from-pantheon-not-wikidata.md, 0008-discoveries-sourced-from-curated-list-not-wikidata-query.md, 0009-wars-sourced-from-curated-list-plus-container-nesting.md
---

# Fetch filters by sitelink threshold instead of ORDER BY

Fetch-stage SPARQL queries never `ORDER BY` sitelinks — at this corpus size the query times out. They use a sitelink threshold filter instead, and ranking happens later in the Score stage, not in Fetch.
