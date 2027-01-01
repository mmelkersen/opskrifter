# Mine opskrifter

En hjemmeside med alle mine opskrifter. Den kører på GitHub Pages, og opskrifterne ligger i `opskrifter.json`.

## Kom i gang

1. **Slå siden til:** Gå til *Settings → Pages*, vælg *Deploy from a branch*, `main` og `/ (root)`, og tryk *Save*. Siden er klar efter et par minutter på `https://<brugernavn>.github.io/<repository>/`.
2. **Forbind din enhed:** Tryk på *GitHub* øverst på siden, og følg vejledningen til at lave en nøgle. Det er kun nødvendigt for at tilføje og rette, ikke for at læse. Hver enhed skal forbindes én gang.

På telefonen kan du vælge *Føj til hjemmeskærm* og bruge siden som en app.

## Indkøbsliste i Noter

Åbn en opskrift, vælg antal, og sæt kryds ved det, du har i forvejen. Tryk *Kopiér indkøbsliste*, og sæt ind i Noter, eller tryk *Del* og vælg Noter. I Noter kan du markere linjerne og trykke på tjekliste-knappen.

## Find billigste butik

Tryk på *Find billigste butik* i en opskrift for at sammenligne Netto, Rema 1000 og Føtex. Det kræver en gratis nøgle fra [prej.dk/api](https://prej.dk/api), som indsættes én gang på hver enhed. Læg aldrig nøglen i dette repository.

- Priserne er vejledende og gælder hele pakker. De opdateres én gang i døgnet.
- Økologisk vælges, når butikken har det. Det kan slås fra med *Gå efter økologisk*.
- 365discount er kun med, når en vare er billigere i deres tilbudsavis, for normalpriserne findes ikke hos Prej.
- Varerne genkendes ud fra kataloget i `varer.js`. Rammer en ingrediens forkert, skal den rettes dér.

## Hold skærmen tændt

Slå *Hold skærmen tændt* til øverst i en opskrift. Valget huskes på enheden og gælder, så længe en opskrift er åben på skærmen. Det kræver iOS eller iPadOS 16.4, og 18.4 hvis siden er føjet til hjemmeskærmen.

## Godt at vide

- Et offentligt repository betyder, at alle med linket kan læse opskrifterne. Kun du kan ændre dem.
- Skriv mængden først på hver ingredienslinje (`250 g mel`, `1½ dl mælk`, `2-3 fed hvidløg`), så kan den ganges op og ned.
- Alle ændringer gemmes i repositoryets historik, så en slettet opskrift kan hentes frem igen.
- Nøglen ligger i browseren på enheden. Brug kun en nøgle, der er begrænset til dette repository, og slet den på GitHub, hvis du mister enheden.

## Udvikling

Ingen build. Start en lokal server med `python3 -m http.server`, og kør testene med `npm test`.
