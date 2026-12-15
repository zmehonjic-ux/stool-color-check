# Limitations

Read this before using, demonstrating or building on the app.

## What the app is not

* **Not a medical device** and not a diagnostic tool. It has not been evaluated by any regulator. In the EU, software intended to diagnose would fall under the Medical Device Regulation (MDR); this app is deliberately limited to describing color and recording what the user reports.
* **Not clinically validated.** It has no measured sensitivity, specificity, positive or negative predictive value, or diagnostic accuracy. There are no clinical studies of this app.
* **Not tested on real photos of stool.** Every threshold was set from descriptions in medical sources and tested only on synthetic (drawn) scenes. Numbers in [docs/RESULTS.md](docs/RESULTS.md) describe code behavior on generated images, not accuracy.

## What the camera and the algorithms cannot do

* A photo **cannot detect hidden (occult) blood**. Laboratory stool tests (for example the fecal immunochemical test, FIT) exist for that.
* The app sees **only the marked circles**. A spot outside them is not measured. Even with 5 marked areas, small red spots were missed in synthetic tests.
* Light, water in the bowl, cleaning products, the bowl's color, shadows, glare and the camera's automatic processing change colors. Very warm light (about 2200–2700 K) is a known weak point (open issue G-08); no alternative correction has been adopted.
* The color categories (brown, black, maroon, red, pale, yellow, green, unusual) are an engineering approximation; borderline colors are reported as such.
* Shape (Bristol type) is chosen by the user, not recognized.
* "Measurement quality" describes the photo, not the reliability of any health conclusion. Coverage percentages and the "3 areas" advice are technical, not medical thresholds.

## What the result means

* The referral levels follow public guidance for **adults**. Children and adolescents may need different advice; the app says so.
* **With a photo, the app never concludes that there are no warning signs.** Without a photo, "No warning signs reported" only reflects the answers given; it does not rule out disease.
* Emergency symptoms always take priority. If in doubt, contact a doctor or call the emergency number.
* The browser language does not tell where you are. The app only *suggests* an emergency-number country from the browser region and marks the number as "country not confirmed" until you confirm a country on the start screen or choose one in Settings. The list of countries is short; if yours is missing, use the local emergency number you know.

## Translation

* The original wording is Bosnian/Serbian/Croatian (ijekavian). The English text is a literal translation made in 2.1.0 with AI assistance and checked by automated key/parameter tests, not by a medical translator. Other languages are not available.
* Developer test names in the in-app development mode are not translated.

## Platform

* Offline mode, installation and file downloads need a self-hosted HTTPS deployment; inside some embedded viewers they are unavailable.
* Data stays in one browser on one device. Clearing browser data deletes the diary; local storage does not protect against people who can use the device.
* Automated end-to-end tests now run in Chromium, Firefox and WebKit; all three jobs passed in GitHub Actions on December 15, 2026. WebKit testing is not a substitute for testing native Safari on a physical Apple device. Speech API behavior is simulated in automated tests; audible playback remains unverified.
* **Camera button inside embedded viewers.** "Take photo" asks the browser for the camera (`capture="environment"`). Some embedded viewers ignore that request and open the photo gallery instead: this was observed in the Claude app's built-in artifact view on a phone, while Google Chrome on the same phone opened the camera. The app cannot override this; use a regular browser, or take the photo first and choose it from the gallery.
* **GitHub Pages and shared storage.** All GitHub Pages sites of one account share one web origin (`<user>.github.io`), so a full copy of the app hosted there would share browser storage rules with the owner's other pages. That is one reason why the Pages workflow publishes only the public demo, which stores nothing. Host the full app on its own origin.
* **Public demo.** The public demo shows only how a drawn sample's color is described. It does not show the emergency questions, the shape step or the assessment of the full app, so it is not a complete picture of how the app behaves.
