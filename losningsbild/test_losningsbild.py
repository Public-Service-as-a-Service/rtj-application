"""Kör: python3 -m unittest discover -s losningsbild"""
import datetime
import unittest

from losningsbild import DRIFT, MOTOR_UTV, RTJ_UTV, UTV, WEBB, Kod, bild_delar, sida

DAG = datetime.date(2026, 12, 30)


def delen(titel, andringar=None):
    return next(d for grupp in bild_delar(Kod(andringar=andringar)).values() for d in grupp if d.titel == titel)


def bytt(fil, fran, till):
    text = Kod().las(fil)
    assert fran in text, f"{fran} finns inte i {fil}"
    return {fil: text.replace(fran, till)}


class Losningsbild(unittest.TestCase):
    def test_en_koppling_som_blir_riktig_byter_lage(self):
        self.assertEqual(delen("Citizen").lage, "m")
        self.assertEqual(delen("Citizen", bytt(RTJ_UTV, "http://rtjp-mockgw:8080/citizen/3.0/2281", "${CITIZEN_URL}")).lage, "f")

    def test_simulerad_eneo_visas_som_mockad(self):
        self.assertEqual(delen("Eneo, granskning").lage, "f")
        self.assertEqual(delen("Eneo, granskning", bytt(RTJ_UTV, "url: ${ENEO_URL:}", "url: http://rtjp-mockgw:8080/eneo")).lage, "m")

    def test_motorns_kopplingar_foljer_listan_over_simulerade_system(self):
        self.assertIn("NATEV", delen("Motorns kopplingar").text)
        utan_natev = bytt(MOTOR_UTV, "remissinstans,natev,", "remissinstans,")
        self.assertNotIn("NATEV", delen("Motorns kopplingar", utan_natev).text)
        self.assertEqual(delen("NATEV", utan_natev).etikett, "Delvis mockat")
        inga = bytt(MOTOR_UTV, "systems: polisen,miljokontoret,remissinstans,natev,daedalos", "systems:")
        self.assertEqual(delen("Motorns kopplingar", inga).lage, "f")
        self.assertEqual(delen("Polisen och miljökontor", inga).lage, "f")

    def test_tillstandens_process_ar_avstangd_i_drift_tills_kopplingarna_finns(self):
        titel = "Process: brandfarlig och explosiv vara"
        self.assertEqual(delen(titel).text, "Körs i utvecklingsmiljön. Avstängd i test och produktion tills de riktiga kopplingarna finns.")
        i_drift = bytt(DRIFT, "PROCESSMODELLER:-bpmn/egensotning.bpmn", "PROCESSMODELLER:-bpmn/egensotning.bpmn,bpmn/explosiv-vara.bpmn")
        self.assertEqual(delen(titel, i_drift).text, "Körs i utvecklingsmiljön. Ingår i driftfilen.")

    def test_okand_andring_visas_aldrig_som_en_gammal_uppgift(self):
        utan_fil = {f"{WEBB}/services/notis.service.ts": None}
        self.assertEqual(delen("Handläggarlista", utan_fil).lage, "o")
        html, fel = sida(Kod(andringar=utan_fil), DAG)
        self.assertIn("Behöver kontrolleras", html)
        self.assertTrue(any(f.startswith("Handläggarlista:") for f in fel))

    def test_en_saknad_koppling_som_borjar_byggas_maste_ses_over(self):
        self.assertEqual(delen("Party Assets").lage, "s")
        self.assertEqual(delen("Party Assets", {UTV: Kod().las(UTV) + "\n# PARTY_ASSETS_URL party-assets\n"}).lage, "o")

    def test_sidan_visar_byggdatum_och_datum_for_det_som_satts_for_hand(self):
        html, _ = sida(Kod(), DAG)
        self.assertIn("Den här byggdes 2026-12-30", html)
        self.assertIn("Backup och övervakning (2026-12-30)", html)

    def test_startsidan_oppnar_bilden_i_egen_flik_bara_i_utveckling(self):
        start = Kod().las("web/frontend/src/routes/StartPage.tsx")
        self.assertRegex(start, r'\{demo && \(\s*<Button [^>]*href="/losningsbild" target="_blank" rel="noopener"')

    def test_bilden_ligger_bakom_losenordet_och_bara_i_utveckling(self):
        proxy = Kod().las("proxy/default.conf.template")
        self.assertRegex(proxy, r"location = /losningsbild \{")
        self.assertNotIn("auth_basic off", proxy)
        self.assertNotRegex(Kod().las("docker-compose.drift.yml"), r"\./?proxy|proxy/Dockerfile")


if __name__ == "__main__":
    unittest.main()
