# PawImpact AI — browser-only public demonstration

PawImpact AI predicts slow-adoption risk from a profile using a trained CatBoost classifier and estimates photo popularity from a MobileNetV3 feature extractor and CatBoost regressor. The static version exports the trained numeric tree splits and CNN to run inference inside the visitor's browser. The image is processed locally; no paid inference API is used.

The displayed 24 pet profiles are entirely invented and scored by the trained adoption model. They are not active rescue appeals. Real historical rows, original images, identifiers and rescuer records are not included in this static bundle. Model use and distribution remain subject to the relevant dataset/competition and model licenses; check these before public sharing.

## Browser testing

Serve these files through an HTTP server. Open `index.html`. Select an invented profile, record a simulated donation, adjust the adoption profile, upload a JPG/PNG for client-side CNN inference, and try sponsor credits. Open `verify.html` for parity checks on an exported synthetic normalized tensor and original model outputs. Actual image preprocessing in the browser can differ slightly from torchvision/PIL.

## Deployment

GitHub Pages can serve this static folder, including the original trained tree and CNN representations. The website needs network access initially to load ONNX Runtime Web 1.22.0 from the jsDelivr CDN and retrieve the model assets. No backend or Python server is required after deployment. The browser CPU runs the inference.

The simulator and ledger are hypothetical, local to one browser, editable/resettable and not a shared payment ledger. Daily and budget controls demonstrate logical behavior; they are not actual identity or fraud verification. The original Windows FastAPI version retains its stronger transaction-based demo ledger. A real production fundraising system must add authenticated users, sponsor approvals, persistent authoritative ledger, payment provider and verified payout, privacy and consent processes, and real engagement controls.

No actual payments, sponsors or shelters are verified by this demo. Popularity is not donation conversion, and slow adoption risk is not medical urgency. Model parity does not establish independent accuracy or fundraising lift.
