# Preferred placement and neighboring transitions

The old optimizer used an 18-point distance cost. A six-BPM target difference alone could exceed that cost, so a flexible closer could move to the opener. The correction gives the selected region priority before comparing musical fit. Exact position locks remain unchanged.

For a 25-track set, Opening is tracks 1–3 and Closing is tracks 23–25. Other set sizes use the first or final rounded-up 12% of slots. Early is centered at 20%, Middle at 50%, Late at 80%, and Peak-Time at the existing energy profile’s strongest point. Middle allows 15 percentage points on either side; the other regions allow 12. Small sets always have at least one preferred slot.

Within that region, the existing movable-song BPM, key and energy score and distance cost choose a position. If protected tracks occupy every available preferred slot, the song goes to the nearest free slot and visible feedback explains the exception. Several flexible songs can exchange uncommitted positions. Previously committed protected positions are never overwritten.

The generator adapts its local tempo target toward required songs within about three slots in a 25-track set. After placement, it rebuilds automatic neighbors outwards using the same eligible pool, recording families, recency cost and existing musical scoring terms. Required identities, exact locks and pins stay reserved. Preferred-artist coverage and final local smoothing still run afterward. Unavoidable tempo or key conflicts produce guidance to audition or swap a neighbor, change tempo settings or choose a different region.

This intentionally changes flexible Must-Play placement. A previous test that deliberately forced an opener to track 11 was updated to require a position in the opening region. All eleven frozen generation-order files remain byte-for-byte unchanged. Generation without Must-Play requests has the same tempo targets and musical scores. XML, saving and identity formats are unchanged.

The regression fixture is wholly fictional. It reproduces a 25-track Festival set with 125–132 BPM targets, a middle requirement and a 126 BPM / 8A requested closer, with 3,206 and 10,000 synthetic records. It covers flexible and fixed endpoints, refresh, exact restore, an occupied preferred region, and conflicting exact locks.

Build now initializes an exact position for a newly required song using the pending draft’s region, duration and profile when that song is absent from the working set. It previously defaulted to slot 1. Existing selected songs retain their current slot when locked. The form displays the proposed exact position for review before generation.
