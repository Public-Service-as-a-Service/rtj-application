"""Testguidens 13 block i processens ordning. Varje steg som börjar med "- [ ]" blir en bock."""

BLOCK = [
(1, "Egen sotning", 20, """Karin får sin ansökan beviljad automatiskt. Annas ansökan gäller en annan fastighet och handläggs av Hampus.

**Använder:** inget. **Skapar:** ES-Karin och ES-Anna.

### Karin ansöker och får beslut direkt

- [ ] Logga in som Karin. Ladda ner hennes brandskyddskontroll och kursintyg från översikten.
- [ ] Välj Ny ansökan och Egen sotning. Svara Ja på båda frågorna om fastigheten. Dra och släpp de två intygen i sina rutor och skicka.
- [ ] Vänta några sekunder och öppna ärendet. Ansökan ska vara beviljad. Det här ärendet kallas **ES-Karin** i guiden.
- [ ] Välj Mina beslut. Beslutet visas med giltighet på sex år och står som Kan inte överklagas, eftersom det inte har gått Karin emot.

### Anna ansöker för en annan fastighet

- [ ] Logga ut och logga in som Anna. Välj Ny ansökan och Egen sotning.
- [ ] Svara Nej på att ansökan gäller folkbokföringsadressen. Skriv STOCKHOLM VASASTADEN 1:1. Fältet ska markeras med att fastigheten måste ligga i Sundsvall, Timrå eller Ånge.
- [ ] Skriv ÅNGE BORGSJÖ 2:3 och svara Nej på om du äger fastigheten. Bifoga två av Annas testdokument och försök skicka. Det ska stoppas, eftersom kopplingen till fastigheten saknas.
- [ ] Skriv din koppling, till exempel arrendator, och skicka. Det här ärendet kallas **ES-Anna**.
- [ ] Öppna ES-Anna. Rutan Lägg till bilagor ska synas. Lägg till en fil.

### Hampus handlägger

- [ ] Logga in som Hampus. Klockan ska visa att ett nytt ärende har kommit in. Välj Arbetskö. ES-Anna ska stå som Ny.
- [ ] Öppna ES-Anna. Nästa steg visar den automatiska granskningen och varför ansökan behöver granskas. Ansökan visar svaren om fastighet och ägande.
- [ ] Tryck Tilldela mig. Logga in som Anna och öppna ES-Anna. Rutan Lägg till bilagor ska vara borta.
- [ ] Logga in som Hampus. Tryck Godkänn. Motiveringen är förifylld och kan skrivas om. Bekräfta.
- [ ] Logga in som Anna. Beslutet ska synas i ärendet och under Mina beslut, med Visa och Ladda ner.

**Prövar:** digital ansökan, automatisk granskning, beslut direkt, annan fastighet (R4, I6), kommunkontroll (I4), bilagor efter inskick (I7), arbetskö och status Ny (I3, I1), motivering (I2)."""),
(2, "Anläggningar och verksamhetskortet", 15, """Registret, sökningen och verksamhetskortet. Inga ärenden skapas, men Bergschakt Birsta ändras.

**Använder:** inget. **Skapar:** inget.

### Sök och exportera

- [ ] Logga in som Hampus och välj Anläggningar.
- [ ] Sök på Hamnkrogen. Kustbryggan ska hittas på sitt tidigare namn. Sök också på ett organisationsnummer och på en fastighet.
- [ ] Filtrera på Timrå och tillsynsklass B. Exportera till Excel och öppna filen.

### Verksamhetskortet

- [ ] Öppna Hotell Norra Kajen. Se grunden för tillsyn (bland annat byggnadsminne), den kommande fastighetsägaren och tryck Jämför lagfarna ägare. Avvikelsen ska visas.
- [ ] Öppna Kustbryggan och klicka på Kustbryggan Restaurang & Bar AB bland parterna. Företagets uppgifter, roller och anläggningar ska synas, med Hamnkrogen som tidigare nyttjanderättshavare.
- [ ] Öppna Bergschakt Birsta. Den har Ingen tillsyn, och skälet ska stå.
- [ ] Ändra status på Bergschakt Birsta till Makulerad med motivering. Återöppna den sedan med ett nytt namn. Det gamla namnet ska stå som tidigare namn, och båda ändringarna ska stå i ändringsloggen.

### Tillsynsintervall

- [ ] Logga in som Tilda. Ändra tillsynsintervallet för typen Hotell. Ändringen ska synas i ändringsloggen för Hotell Norra Kajen.

**Prövar:** anläggningen som objekt (1), grund för tillsyn och klass (2), sökning, filter och export (3, 28), makulera och återöppna (5), intervall per typ (6), skäl för lång frist (7), parter över tid, Lantmäteriet, organisationsvyn."""),
(3, "Tillstånd för explosiv vara", 35, """Karins ansökan om förnyat tillstånd, i riktlinjens ordning: polisen underrättas direkt, komplettering, tillsyn på den befintliga anläggningen, prövning och beslut.

**Använder:** inget. **Skapar:** TV-Karin.

### Karin ansöker för sitt företag

- [ ] Logga in som Karin och välj Ny ansökan och Tillstånd för explosiv vara.
- [ ] Tryck Fyll i exempeluppgifter. Välj Förnyat tillstånd. Se varorna med typ, riskgrupp, samhanteringsgrupp och nettovikt.
- [ ] Dra och släpp situationsplanen och riskbedömningen från översikten och skicka. Det här ärendet kallas **TV-Karin**.

### Hampus handlägger

- [ ] Logga in som Hampus. Öppna TV-Karin från notisen eller arbetskön. Följ Nästa steg och tryck Tilldela mig. Överst ska stå Befintlig anläggning och första kontroll senast om tre veckor.
- [ ] Remissen till Polismyndigheten ska redan vara skickad, eftersom processen underrättar polisen när ansökan kommer in. Svar senast är tre veckor fram, och remissen ska vara märkt Simulerad, inget har skickats. Polisens referens (simulerad) står i ärendets historik.
- [ ] Tryck Begär komplettering, välj Telefon, skriv vad som saknas och en tjänsteanteckning över samtalet. Utan anteckning ska det inte gå.
- [ ] Logga in som Karin. Ärendet visar vad som ska kompletteras. Ladda upp en fil.
- [ ] Logga in som Hampus. Notisen visar att Karin har kompletterat. Markera ansökan som fullständig. Beslut senast ska vara tre månader fram.
- [ ] Logga in som Karin. Ärendet visar mottagningsbeviset och när beslut senast fattas.
- [ ] Som Hampus: registrera polisens svar med en fil.
- [ ] Under Befintlig anläggning: tillsyn enligt 21 § LBE, lämna Planerat besök tomt eller välj ett datum och tryck Inled tillsyn. Öppna tillsynen från länken, fyll i protokollet utan anmärkning och spara. Välj Avskrivning – inga brister och fatta beslut. Gå tillbaka till TV-Karin. Steget ska vara klart.
- [ ] Pröva Karin och Olle Lind och godkänn båda.
- [ ] Välj Bifall med villkor, skriv villkoren och kryssa i att avsyning ska göras. Välj situationsplanen som bilaga och fatta beslut. Under Beslut och tillstånd ska både tillståndet och ett eget beslut om godkännande av föreståndare och deltagare finnas. Tillståndet ska gälla i exakt tre år.
- [ ] Under Uppföljning: välj utfallet Inga brister, skriv en tjänsteanteckning och tryck Avsyning genomförd. Ladda om sidan och kontrollera att processen har registrerat tillståndet i NATEV och DAEDALOS (simulerat).

### Karin ser tillståndet

- [ ] Logga in som Karin. Tillståndet ska finnas under Mina tillstånd. Under Mina beslut finns tillståndet, som går att överklaga eftersom det har villkor, och beslutet om godkännande av föreståndare och deltagare.

**Prövar:** ansökan för företag, subtyp, varor enligt föreskriften (37, 38), polisens yttrande (14 § FBE), komplettering med tjänsteanteckning, mottagningsbevis och tre månader (17 § FBE), tillsyn på befintlig anläggning (21 § LBE), lämplighetsprövning och eget beslut om godkännande (46), motivering (36), bilagor i beslutet (42), avsyning med utfall, NATEV, Mina tillstånd, notiser."""),
(4, "Tillstånd för brandfarlig vara", 15, """Annas ansökan för drivmedelsstationen, med samråd.

**Använder:** inget. **Skapar:** TB-Anna.

- [ ] Logga in som Anna och ansök om tillstånd för brandfarlig vara med exempeluppgifterna och hennes testdokument. Det här ärendet kallas **TB-Anna**.
- [ ] Logga in som Hampus och öppna TB-Anna. Mängderna ska vara summerade i föreskriftens kategorier, med bensin och diesel på var sin sida om 30 °C.
- [ ] Tilldela dig ärendet. Överst ska stå Ny anläggning. Remissteget visar vad miljökontoret i Sundsvall vill ha på remiss.
- [ ] Skicka en remiss för samråd till miljökontoret, eftersom det är en tankstation, och registrera svaret. Markera ansökan som fullständig.
- [ ] Steget Ny anläggning: avsyning ska vara klart utan tillsyn. Bedöm föreståndaren som Lämplig.
- [ ] Under Beslut är Bifall med villkor förvalt, med avsyning ikryssat. Fatta beslut. Det ska inte bli något eget beslut om föreståndaren.
- [ ] Under Uppföljning: välj utfallet Brister, skriv en tjänsteanteckning och tryck Avsyning genomförd. En tillsyn ska inledas och länkas.
- [ ] Välj Brandfarlig vara i menyn. Tillståndet ska finnas där med giltighetstid på fem år.

**Prövar:** mängder per kategori (35), samråd per kommun, ny anläggning med villkor om avsyning (16 § FBE), bedömning av föreståndare, avsyning med brister som leder till tillsyn, giltighetstid, tillståndsregistret (27)."""),
(5, "Avslag med kvalitetsgranskning", 20, """En ny ansökan från Karin föreläggs om komplettering och avslås med förbud, och avslaget granskas av Tilda. Avslaget överklagas i block 10.

**Använder:** inget. **Skapar:** AV-Karin.

- [ ] Logga in som Karin och skicka en ny ansökan om explosiv vara med exempeluppgifterna, med en person med betydande inflytande. Det här ärendet kallas **AV-Karin**.
- [ ] Logga in som Hampus. Tilldela dig AV-Karin. Begär komplettering per e-post. Tryck sedan Förelägg om komplettering, skriv handlingarna och en sista dag om en vecka och skicka.
- [ ] Logga in som Karin. AV-Karin visar föreläggandet som PDF med sista dag.
- [ ] Logga in som Hampus. Markera ansökan som fullständig och tryck Förläng handläggningstiden med ett skäl. Beslut senast ska flyttas tre månader och knappen försvinna.
- [ ] Pröva personerna. Godkänn inte föreståndaren, och skriv varför.
- [ ] Panelen ska förklara att tillstånd inte kan beviljas och föreslå avslag med förbud. Skicka avslaget till kvalitetsgranskning.
- [ ] Logga in som Tilda. Klockan visar att ett beslutsförslag väntar. Skicka tillbaka förslaget. Det ska kräva en kommentar.
- [ ] Logga in som Hampus. Notisen visar att förslaget skickades tillbaka. Justera motiveringen och skicka igen.
- [ ] Som Tilda: godkänn förslaget. AV-Karin ska vara avslaget, och Karin ska få beslutet.
- [ ] Logga in som Vera och öppna AV-Karin. Hon ska kunna läsa men inte handlägga.

**Prövar:** föreläggande om komplettering, förlängd handläggningstid (17 § FBE), lämplighetsprövning (46), avslag med förbud och kvalitetsgranskning av en annan handläggare, kommentar vid återsändning, notiser mellan handläggare, läsbehörighet."""),
(6, "Ändringar och anmälningar", 20, """En ändring av hotellet, nya personer på Karins tillstånd och en anmälan enligt 18 a § som leder till tillsynen i block 7.

**Använder:** TV-Karin. **Skapar:** TS-Böle.

### Ändring av en anläggning

- [ ] Logga in som Hampus och öppna Hotell Norra Kajen. Tryck Anmäl ändring, välj Ändring av anläggningen och ange anmälare och beskrivning.
- [ ] Öppna hotellet igen. Det ska visa att en ändring pågår.
- [ ] I ändringsärendet: sätt tillsynsfristen till 8 år och försök spara utan skäl. Det ska inte gå. Skriv ett skäl och avsluta den nuvarande fastighetsägaren per ett datum. Behåll namnet, eftersom hotellet används i senare block.
- [ ] Kontrollera Före och efter och spara utkastet. Försök godkänna utan hela kontrollistan. Det ska inte gå. Bocka av och godkänn.
- [ ] Öppna hotellet. Ändringsloggen ska visa varje fält med före, efter och vem som beslutade.

### Karin anmäler nya personer

- [ ] Logga in som Karin och öppna Mina tillstånd. Tryck Anmäl ändrade personer på TV-Karin. Anmäl en ny föreståndare och en person med betydande inflytande, med namn och personnummer.
- [ ] Logga in som Hampus. Notisen visar anmälan. Karin och Olle Lind ska finnas med som redan på tillståndet, eftersom alla prövas på nytt. Pröva alla och godkänn anmälan. Ett samlat beslut om godkännande ska skapas, och den nya föreståndaren ska stå som part på Böle Bergteknik förråd.

### Anmälan enligt 18 a §

- [ ] Som Hampus: öppna Böle Bergteknik förråd och anmäl en ändring av typen Anmälan enligt 18 a § LBE. Godkänn med motivering och kontrollista.
- [ ] Tryck Starta tillsyn vid anmälan. En tillsyn enligt LBE öppnas. Den kallas **TS-Böle** och fortsätter i block 7.

**Prövar:** ändring genom ändringsärende (5), skäl för lång frist (7), före och efter, kontrollista, ändringslogg, ny föreståndare och personer med prövning (45, 46), anmälan enligt 18 a § med tillsyn (47)."""),
(7, "Tillsyn", 40, """Tillsynen på Böle går hela vägen från protokoll till avslutad uppföljning. Två tillsyner till startas: en utan brister och en med samråd.

**Använder:** TS-Böle. **Skapar:** TS-Granen och TS-Hotell.

### Protokoll och brister

- [ ] Logga in som Hampus och öppna TS-Böle från Tillsyn i menyn eller från Böle Bergteknik förråd. Boka platsbesök.
- [ ] Fyll i protokollet: datum, närvarande och resultat för alla kontrollpunkter. Markera två punkter som Brist, skriv en anteckning och spara. Raden under ska visa hur många punkter som är bedömda.
- [ ] Under Brister ska de två bristerna finnas. Lägg till ett foto på en av dem.

### Kommunicering och yttrande

- [ ] Fyll i verksamhetens e-postadress och spara. Skicka kommuniceringen. Fristen ska bli tio arbetsdagar, eftersom tillsynen gäller LBE.
- [ ] Logga in som Karin. TS-Böle visar bristerna och sista dag att yttra sig. Skriv ett yttrande och bifoga ett foto.

### Föreläggande med kvalitetsgranskning

- [ ] Logga in som Hampus. Notisen visar yttrandet. Välj Föreläggande. Tjänsten ska säga att beslutet får vänta tills svarstiden har gått ut. Markera att beslutet måste fattas omedelbart och skriv ett skäl, så att testet kan fortsätta. Skriv krav för varje brist. Sätt åtgärdstiden för den ena bristen till igår, så att vite kan provas. Skicka till kvalitetsgranskning.
- [ ] Logga in som Tilda och godkänn. TS-Böle ska gå till uppföljning, och anläggningens senaste tillsyn ska vara uppdaterad.

### Uppföljning

- [ ] Logga in som Hampus. Klockan visar att åtgärdstiden har passerat. Skapa ett förslag om vite med belopp och motivering. Tjänsteskrivelsen till direktionen ska skapas.
- [ ] Logga in som Karin och rapportera att en brist är åtgärdad, med ett foto.
- [ ] Logga in som Hampus. Välj Godtas inte och skriv varför.
- [ ] Logga in som Karin. Hon ser varför åtgärden inte godtogs. Rapportera en ny åtgärd, och en åtgärd för den andra bristen.
- [ ] Logga in som Hampus. Godkänn båda och tryck Avsluta tillsynen med avskrivning. Karin ska få beskedet, och avslutet ska stå i anläggningens ändringslogg.

### En tillsyn utan brister

- [ ] Som Hampus: öppna Brf Granen 4 och tryck Ny tillsyn. Välj LSO och Tematillsyn. Det här ärendet kallas **TS-Granen**.
- [ ] Fyll i protokollet med alla punkter utan anmärkning och spara. Välj Avskrivning – inga brister och fatta beslut. Tillsynen ska avslutas direkt.

### En tillsyn utan platsbesök, med samråd

- [ ] Öppna Hotell Norra Kajen och tryck Ny tillsyn med LSO. Det här ärendet kallas **TS-Hotell**.
- [ ] Välj Tillsyn utan platsbesök och skriv motiveringen.
- [ ] Under Beslut ska samråd föreslås, eftersom hotellet är byggnadsminne. Skicka samråd till Länsstyrelsen och registrera ett svar. Låt TS-Hotell vara obeslutad. Den används i block 12.

**Prövar:** LSO- och LBE-checklistan (16), tillsyn utan platsbesök (17), brister från protokollet, kommunicering med frist, yttrande på Mina sidor, föreläggande med krav, kvalitetsgranskning, samråd (18), uppföljning på Mina sidor, vite, avskrivning, ett ärende per anläggning."""),
(8, "Remisser, tips och dokumentation", 25, """Två remisser besvaras, ett tips leder till tillsyn och händelser dokumenteras.

**Använder:** inget. **Skapar:** TS-Folkets hus.

### Remiss från Alkohol och tobak

- [ ] Logga in som Hampus och öppna Kustbryggan. Tryck Hämta remiss från Alkohol och tobak. Remissen får deras ärendenummer och ett svarsdatum.
- [ ] Välj Avstyrker, skriv motiveringen och tryck Skicka yttrandet till Alkohol och tobak. Remissen ska avslutas, och yttrandet ska finnas som PDF.

### Remiss om bygglov

- [ ] Öppna Hotell Norra Kajen och tryck Ny remiss. Välj Bygglov och ange remittent, ärendenummer och svar senast om två dagar. Bifoga en ritning.
- [ ] Klockan ska visa en bevakning om att yttrandet ska vara klart.
- [ ] Registrera ett platsbesök med foto. Välj Tillstyrker med villkor, skriv villkoret och skicka.

### Tips som leder till tillsyn

- [ ] Öppna Folkets hus Ånge och tryck Dokumentera händelse. Välj Tips om brister i brandskyddet, beskriv tipset och spara.
- [ ] Försök avsluta utan motivering. Det ska inte gå.
- [ ] Välj Tillsyn inleds med LSO, skriv motiveringen och tryck Inled tillsyn. En händelsebaserad tillsyn öppnas med hänvisning till tipset. Den kallas **TS-Folkets hus**.

### Räddningsinsats och dokumentation

- [ ] Öppna Kustbryggan och dokumentera en bedömning efter räddningsinsats. Insatsrapporten från Daedalos ska visas. Avsluta med motivering.
- [ ] Dokumentera ett samtal och en iakttagelse med foto. Båda ska hamna i samma dokumentationsärende, och anläggningens uppgifter ska vara oförändrade.
- [ ] Öppna fliken Ärenden på Kustbryggan. Remissen, bedömningen och dokumentationen ska finnas där.

**Prövar:** remissyttrande med fyra utfall (44), svar till Alkohol och tobak (44), svar senast (14, 15), tips som måste bedömas (48), bedömning efter räddningsinsats med insatsrapport (19), dokumentation av händelser."""),
(9, "Arbetskö, meddelanden och tid", 15, """Det gemensamma arbetet i alla ärenden, på ärenden som redan finns.

**Använder:** TS-Folkets hus och TV-Karin. **Skapar:** inget.

### Arbetskön

- [ ] Logga in som Hampus och välj Arbetskö. Under Filtrera: välj Mina ärenden, sedan Nya, utan handläggare, en ärendetyp och sök på en anläggning. Raden Visar beskriver urvalet. Tryck Rensa filter.
- [ ] Öppna TS-Folkets hus. Högst upp finns raden Meddelanden, svar senast och tid. Tryck Visa, välj fliken Svar senast och sätt ett datum inom en vecka.
- [ ] Tryck Tillbaka. Du ska komma till arbetskön, där TS-Folkets hus ligger överst med datumet markerat.

### Tid och tidslinje

- [ ] I TS-Folkets hus, fliken Tid: registrera 90 minuter med vad tiden avser. Nedlagd tid och handläggningstid ska visas.
- [ ] Tidslinjen längre ner ska visa alla händelser med vem som gjorde vad, senaste först.

### Meddelanden

- [ ] Öppna TV-Karin. Under Meddelanden: skriv ett meddelande till Karin och skicka.
- [ ] Logga in som Karin. Klockan visar meddelandet. I TV-Karin är Meddelanden utfällt med ett nytt meddelande. Svara och bifoga en fil.
- [ ] Logga in som Hampus. Raden visar ett nytt meddelande och är utfälld. Tryck Spara i ärendet på filen. Den ska markeras som sparad och finnas bland ärendets bilagor.

**Prövar:** gemensam arbetskö med frister, sök och filter (I3, Ö1), svar senast (15), meddelanden med val av bilagor (22, R1), tidsregistrering (R5), tidslinje och logg (20, 21)."""),
(10, "Överklagan och återkallelse", 25, """Karin överklagar avslaget från block 5 hela vägen till länsstyrelsens beslut. Hennes egen sotning återkallas, och återkallelsen överklagas.

**Använder:** AV-Karin och ES-Karin. **Skapar:** överklaganden.

### Karin överklagar avslaget

- [ ] Logga in som Karin och välj Mina beslut. Alla beslut visas. Beviljade beslut står som Kan inte överklagas. Avslaget i AV-Karin har knappen Överklaga och sista dag.
- [ ] Tryck Överklaga, skriv vad som ska ändras och bifoga en fil.
- [ ] Logga in som Hampus. Notisen visar överklagandet, och AV-Karin visar att beslutet är överklagat.
- [ ] Öppna överklagandet. Rättidsprövningen visar delgivning, sista dag och när överklagandet kom in. Välj Kom in i rätt tid.
- [ ] Ompröva: välj Beslutet ändras inte och skriv motiveringen.
- [ ] Välj handlingar och skriv yttrandet. Ange vem som har kvalitetsgranskat skrivelsen. Du själv ska inte gå. Tryck Överlämna till länsstyrelsen. Ett diarienummer hos Länsstyrelsen Västernorrland ska visas.
- [ ] Logga in som Karin. Under Mina beslut står att överklagandet ligger hos länsstyrelsen.
- [ ] Logga in som Hampus. Registrera länsstyrelsens beslut med utfall och datum, och bifoga beslutet. Överklagandet ska avslutas, och beslutet ska stå i AV-Karins tidslinje.

### Återkallelse av egen sotning

- [ ] Öppna ES-Karin. Under Bevakning av medgivandet: tryck Den sökande har flyttat.
- [ ] Klockan visar ett förslag om återkallelse. Bekräfta återkallelsen med motivering.
- [ ] Logga in som Karin och välj Mina beslut. ES-Karin har nu två beslut: beviljandet, som står som återkallat, och Återkallelse av medgivande, med eget beslutsdokument. Överklaga återkallelsen.
- [ ] Logga in som Hampus. Rättidspröva och ompröva med Beslutet ändras helt enligt överklagandet. Överklagandet ska förfalla.

### Ett överklagande som kommer för sent

- [ ] Öppna AV-Karin och tryck Registrera överklagande. Ange ett delgivningsdatum mer än tre veckor före inkomstdatumet. Avvisa det som för sent, med motivering.

**Prövar:** överklagan av beslut som gått den sökande emot (FL 42 §), rättidsprövning (FL 45 §), omprövning (FL 38–39 §§), överlämnande till länsstyrelsen (FL 46 §, 34 § LBE) med kvalitetsgranskad skrivelse, länsstyrelsens beslut, automatisk återkallelse med bekräftelse (R6), återkallelse som eget beslut."""),
(11, "Sekretess, behörighet och hjälp", 15, """Vem som får se vad, och hjälpen i arbetet.

**Använder:** TV-Karin, TS-Folkets hus och Kustbryggan. **Skapar:** inget.

### Behörighet per sakområde

- [ ] Logga in som Vera. Hon har bara sakområdet LSO. I arbetskön ska inga tillstånd för brandfarlig eller explosiv vara synas.
- [ ] Logga in som Tilda och välj Organisation och behörighet. Organisationen och kommunerna visas. Ge Vera även Explosiv vara.
- [ ] Logga in som Vera. TV-Karin ska nu synas och gå att öppna.

### Sekretess på ett ärende

- [ ] Logga in som Hampus och öppna TS-Folkets hus. Tryck Sekretessmarkera ärendet, välj nivå och skriv skäl. En röd banner ska visas.
- [ ] Logga in som Vera. I arbetskön står ärendet som Sekretessmarkerat ärende. Öppna det. Du ska få en spärrsida.
- [ ] Logga in som Tilda och öppna TS-Folkets hus. Det ska gå, och tidslinjen ska visa att Tilda har läst ärendet.

### Sekretess på en anläggning

- [ ] Som Tilda: öppna Kustbryggan och tryck Sekretessmarkera anläggningen. Ärendena på anläggningen ska få bannern, och Vera ska inte kunna öppna dem.
- [ ] Häv båda markeringarna med Häv i bannern.

### Hjälp

- [ ] Som Hampus: tryck på frågetecknet uppe till höger. Välj en ärendetyp och läs processbeskrivningen.
- [ ] Fråga assistenten till exempel ”Hur lång kommuniceringsfrist gäller vid LBE?”. Svaret ska ange källan. Fråga något som inte står i riktlinjerna. Assistenten ska säga att den inte har något säkert svar.

**Prövar:** behörighet per sakområde (13), sekretessmarkering med nivåer, spärr och loggning (12), sekretess som ärvs från anläggningen (12), organisation med kommuner, hjälp och assistent (34)."""),
(12, "Fakturering", 20, """Fakturaunderlag på de beslutade ärendena, godkännande och underlag till Raindance.

**Använder:** TV-Karin, TB-Anna, TS-Böle, TS-Granen och TS-Hotell. **Skapar:** fakturaunderlag.

### Fakturering efter beslut

- [ ] Logga in som Hampus och öppna TS-Hotell, som inte är beslutad. Under Fakturering står att faktureringen blir möjlig när beslutet är fattat, och knapparna är grå.

### Fakturaunderlag på tillstånden

- [ ] Öppna TV-Karin. Fakturering visar Underlag saknas. Tryck Nytt fakturaunderlag. Fakturamottagaren ska vara föreslagen med adress.
- [ ] Lägg till Tillstånd explosiv vara, förvaring. Priset ska vara fast. Lägg till Avsyning med 1,5 timmar. Öppna Kontering och se ansvar, underkonto, verksamhet, aktivitet och objekt.
- [ ] Kontrollera vår referens, aviseringsdatum och avitext. Spara. Underlaget ska stå som Ny.
- [ ] Tryck Godkänn underlag. Det ska stå som Godkänd, med vem som godkände.
- [ ] Tryck Redigera och ändra antalet timmar. Underlaget ska bli Ny igen. Godkänn det på nytt.
- [ ] Öppna TB-Anna, skapa ett underlag med Tillstånd brandfarlig vara, hantering och godkänn det.

### Fakturaunderlag på tillsynerna

- [ ] Öppna TS-Böle, skapa ett underlag med Tillsyn LBE, 3 timmar, och godkänn det.
- [ ] Öppna TS-Granen. Tryck Ärendet debiteras inte, skriv varför och spara. Markeringen ska bli Debiteras inte.

### Översikt och Raindance

- [ ] Välj Fakturering i menyn. Alla underlag visas med status och summor per status. Filtrera på kommun och månad, och rensa filtren.
- [ ] Logga in som Tilda. Avslå underlaget för TB-Anna med motivering.
- [ ] Tryck Skicka godkända underlag till Raindance. Underlagen för TV-Karin och TS-Böle ska bli Fakturerade. Ladda ner filen och öppna den i Excel.

**Prövar:** fakturaunderlag (24), förslag på fakturamottagare (24), tjänster, taxa och kontering, Ny till Godkänd med ändring till dagen före avisering, fakturering efter beslut, ärenden som inte debiteras, underlag till Raindance (25)."""),
(13, "Statistik och uppföljning", 10, """Statistiken räknas på allt som har skapats i block 1–12.

**Använder:** alla ärenden. **Skapar:** inget.

- [ ] Logga in som Tilda och välj Statistik och uppföljning. Nyckeltalen visar öppna ärenden, inkomna, beslut, andel beslut inom tre månader och fakturerat.
- [ ] Under Tillsyner: tillsynerna från block 6–8 per månad och kommun, och att en fick föreläggande.
- [ ] Se tillstånden för brandfarlig och explosiv vara och fördelningen av beslutstyper.
- [ ] Under Handläggningstid (tre månader): andelen beslut inom tiden. Listan över ärenden som riskerar att passera kan vara tom, eftersom tiden är tre månader.
- [ ] Under Per handläggare: Hampus med öppna ärenden, beslut, snitt dagar till beslut och tiden från block 9.
- [ ] Under Fakturerat: summorna per kommun och per bolag från block 12.
- [ ] Välj kommun och en annan period. Siffrorna ska ändras. Tryck Ladda ner underlaget och öppna filen i Excel.
- [ ] Logga in som Hampus och öppna sidan. Delen Per handläggare ska inte synas.

**Prövar:** statistik för tillsyn, tillstånd och beslut (29), uppföljning av handläggningstiden (31), chefsvy per handläggare (32), fakturerat per kommun och bolag (33), underlag till statistikverktyget."""),
]
