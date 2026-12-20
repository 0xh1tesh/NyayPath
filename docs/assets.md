# Local assets

The courthouse engraving in [public/court.png](../public/court.png) was created for NyayPath using the built-in OpenAI image generator. It is decorative. No case evidence was generated with it.

## Final image prompt

Very wide landscape header illustration. Fine vintage banknote engraving in rich midnight navy and muted steel-blue ink on plain pure white, with a single pale ochre sun disk partly behind the dome toward upper right. The recognizable Supreme Court of India, Delhi, its large central domed rotunda with one tiny Indian tricolor atop and wide symmetrical colonnaded wings. Viewed at slight angle from ground level across lawn. Beautiful intricate ink pen hatching and stipple work with dense deep blue shadows, detailed lively banyan trees bookending the building and a few fine birds in the sky. Center the dome, fill the width, contain the entire vignette in the middle 75% height, feather all outside edges of drawing to completely blank white paper including bottom. Confident etcher landscape sketch for high-end legal stationery. No shading of the background, no paper grain, no lines framing the drawing, no text or labels, no typography, no branding, no gavel, no scales, no gradients, no photo. 2.4:1 wide horizontal composition.

## Runtime

The production build includes module licenses in `/third-party.txt`, additional component notices and source links in `/runtime/notices.txt`, and the eSpeak NG license in `/runtime/COPYING`. The release script checks for all three files.

- [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) supplied the base style and accessibility recommendations. [Lucide](https://lucide.dev/) supplies icons. Fontsource packages contain EB Garamond, Lato and Noto Sans (Devanagari, Telugu, Tamil, Kannada, Bengali and Malayalam). Font metadata and licenses ship in the respective packages.
- [Tesseract.js](https://github.com/naptha/tesseract.js) runs local OCR using English and optionally Hindi, Telugu, Tamil, Marathi, Kannada, Bengali or Malayalam trained data. [PDF.js](https://github.com/mozilla/pdf.js) renders PDF pages before OCR.
- [Whisper Base](https://huggingface.co/Xenova/whisper-base/tree/64da57285918e20ea79ea5c88eed7197933abaa8) uses quantized graphs via Transformers.js and ONNX Runtime Web. See [the model manifest](../scripts/whisper.json) for checksums.
- Audio playback uses a device-local Hindi or Indian English voice when available. The [eSpeak NG fallback](https://github.com/echogarden/espeak-ng-emscripten) is GPL-3.0. Its COPYING file is included in the local runtime. Before public distribution review applicable notices, redistribution terms and corresponding source obligations for all bundled components, including the [underlying fork](https://github.com/echogarden-project/espeak-ng/tree/fork).
- The [rule and judgment catalog](../src/catalog.json) contains references and original summaries. Source links open external sites only when selected. Review both statutory applicability and translations before considering production use. See [NALSA](https://nalsa.gov.in/) for legal aid.