# PawImpact AI — public research prototype

Live demo: https://wajidalicoder.github.io/pawimpact-ai/

PawImpact AI uses CatBoost for slow-adoption risk ranking and offers a browser-local simulated fundraiser. The 24 profiles are invented. This public release uses real trained adoption trees, a manual photo-improvement checklist, a simulated contribution ledger and a scenario calculator. It does not perform CNN inference or real payments.

The offline research pipeline evaluated a frozen MobileNetV3-Small encoder plus CatBoost. Its weights are not distributed here while redistribution conditions are unresolved. The public checklist uses manually selected attributes; it is not an image scoring model. Public verification covers adoption parity, checklist rules and ledger/economic behavior. The full offline CNN parity results are a separate record.

Historical data, original images and identifiers are not exported here. The browser ledger is editable/resettable by visitors; it is not a trusted payment or identity system. Risk scores are not calibrated probabilities, medical urgency, funding need or donation likelihood. Real rollout requires consent, an authenticated server-side ledger, verified payouts, sponsor contracts and pilot validation.

## Development
Serve the static site over HTTP. Open index.html and verify.html. No paid inference service or Python backend is needed for this public release. The private FastAPI demo separately uses SQLite. Model assets and code remain subject to their respective terms.
## Reproducibility

Final validated Kaggle notebook:
https://www.kaggle.com/code/wajidaliburdi/day-7-pawimpact-ai

The notebook runs on CPU and uses the official
PetFinder competition datasets. All 10 internal
validation checks passed.

## License and Data Usage

Original project source code is licensed under
the Apache License 2.0.

PetFinder competition data remains subject to
its original competition rules and usage terms.

Pretrained MobileNetV3 weights are downloaded
from the official PyTorch source during notebook
execution and are not included in the current
public website distribution.

Third-party software and trained model assets
remain subject to applicable licensing and
data-use permissions.

This project is a research prototype using
synthetic demo profiles and simulated fundraising.
It does not process actual payments.
