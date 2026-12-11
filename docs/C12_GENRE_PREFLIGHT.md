# C12 genre classification and compatibility

The original preflight isolated three missing Explore suggestions while preserving both historical scoring projections. Its 52-case comparison remains in the preceding handoff. This qualification adds the owner-authorized genre policy.

| Surface | Contract |
| --- | --- |
| Genre classification v1 | A normalized lexical alias table returns electronic family, outside, ambiguous or unknown. Recognized compound aliases are evaluated before split labels. Conflicting or partial mixed labels stay uncertain. An auxiliary, explicit electronic `Mix` label is usable with a dedicated XML remixer and corroborated C05 version status. A title keyword, generic remix label or conflicting credit supplies insufficient evidence. |
| Generation and recommendation pools | Explicit outside and ambiguous labels are excluded from automatic pool entry. Recognized electronic families obey the active direction and existing tempo, duration and media rules. Unknown inputs retain the historical fallback. Fixed Keep Song, Must-Play, pins and explicit source identity keep their existing contracts. |
| Suggested Swap and neighbor recommendations | Both take the same automatic genre policy through the recommendation pool. The legacy restrictive settings, exact replacement protections, exclusions, dedupe, scoring and limit still apply. |
| Manual Browse and replacement commands | Existing full-library search, Add rules, command validation and protected-slot refusal remain. Mixed or conflicting labels display genre uncertainty. |
| Scoring and portable compatibility | C10 `tagType` and `genreFamily` still feed the same scoring, energy, profiles and artist-fit calculations. Canonical eligibility is a separate projection. No saved field, recording identity or weight changes. |

`tests/fixtures/c12/classification-v1.json` declares lexical expectations before evaluation. The fixtures cover aliases, outside and hybrid labels, uncertain evidence, credited mix and contradictory version cases. They make no claim about perceived musical similarity. Keep the historical TrackID, raw source genre and version evidence exact.
