# Mallar för beslut och brev

Beslut och brev görs i ärendetjänsten (`rtj-management`). Kommunens tjänst Templating används inte.

**Texterna är utkast.** De är inte juridiskt granskade, och varje sida är märkt med UTKAST tills de är det.

| Mall | Används till | Skapas av |
|---|---|---|
| `egensotning-beslut.html` | Beslut om egen sotning, bifall och avslag | Ärendetjänsten vid beslut, och webben när handläggaren beslutar eller förhandsvisar |
| `egensotning-mottagningsbevis.html` | Mottagningsbevis som mejlas när en handläggare tilldelas ärendet | Ärendetjänsten |
| `raddningstjansten-tillstand-beslut.html` | Alla dokument i tillstånd, tillsyn, remiss, överklagande och återkallelse | Webben |

Filerna ligger i `rtj-management/src/main/resources/documents`. `_brev.html` är den gemensamma layouten med brevhuvud,
sidfot och utkastmärkning. Vilka uppgifter som finns att använda står överst i varje mall.

## Ändra en mall

1. Ändra HTML-filen. Mallarna är skrivna i [Pebble](https://pebbletemplates.io). Använd enkel HTML och CSS, eftersom
   PDF-motorn inte stödjer flexbox eller grid.
2. Kör `mvn verify` i `rtj-management`. Testerna gör riktiga PDF:er av mallarna och läser texten i dem.
3. Ändringen gäller när ärendetjänsten har driftsatts. Dokument som redan är sparade ändras inte.

Lagstöd, villkor och överklagandehänvisning för egen sotning står på två ställen: i mallen, och i
`EgensotningDecisionTextBuilder` som skriver beslutets text i ärendet. För övriga beslut kommer lagrum och
överklagandehänvisning från webben.

## När texterna är granskade

1. Byt ut texten i mallen mot den granskade texten.
2. Ändra `{% set utkast = true %}` till `false` i den mallen, och uppdatera testet `everyPageIsMarkedAsDraft`.
