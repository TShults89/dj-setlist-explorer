# C12 genre eligibility preflight

The bounded change adds three literal electronic labels to Suggested Swap under the existing unrestricted Explore direction. Supported Drum & Bass spelling includes the existing “Drum and Bass” alias. The new path runs only after existing recommendation-pool and command eligibility checks. Existing ordering, scoring, caps, family dedupe, exclusions, protected-slot checks, Browse and House/DJ-led behavior retain their original paths.

The synthetic table in `tests/fixtures/c12/genre-cases.json` assigns evidence classes from the literal tags before evaluating either classifier. These are lexical test controls. They do not represent independent listening judgments or real Rekordbox coverage. The observed columns preserve both historical projections.

| Surface | Existing input and contract |
| --- | --- |
| Generation pool and direction | `genreFamily` and `filterPool` use fine families and retain the legacy unknown fallback. |
| Suggested Swap | `filterRecommendationPool`, `swapEligibility`, a suggestion-only predicate, then existing score and recording dedupe. |
| Browse and manual Swap | Full-library search and existing command refusal reasons. The suggestion predicate is absent. |
| Energy and artist guidance | The coarse `tagType` projection remains part of the historical heuristic. `buildProfiles` uses both projections for different purposes. |
| Neighbor suggestions and Add | Existing operation-specific policies remain in force. |

The executable preflight records Country entering the pool through unknown metadata, Rock excluded as outside, and the mixed Trance/Rock tag remaining ambiguous. It also records Electro House and UK Garage moving through different coarse and fine projections. No pool membership changes in this tranche. The full WA-GEN-01 and WA-ARCH-02 change still requires the agreed outside and hybrid policy, a versioned mapping with separate consumer projections, impact evidence and the frozen baseline checks. This evidence establishes only the literal positive slice of WA-SEL-01.
