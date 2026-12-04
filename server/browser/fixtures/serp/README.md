Hand-built results pages, one for each search engine's layout in catalog/search-layouts/, in the shape the layout expects (a real page is
not fetched: engines change theirs, and the layout's version is what follows). Each has four organic results (example.org, blocked.example,
docs.example.com, news.example.net, in that order), an AI box where the engine has one, and a sponsored block. index.json says
the address each page stands for. server/browser/serp-test.ts reads them with the layouts in a real browser.
