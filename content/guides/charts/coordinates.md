+++
title = "Read a star address"
description = "Use two numbers to locate a point on the celestial sphere."
+++
## North and south

Declination is latitude on the sky. A star at +40° passes overhead for an observer at 40° north. At other latitudes, subtract the absolute difference from 90° to get the altitude at upper transit.

## East and west

Right ascension counts eastward in hours. Each hour covers 15° along the celestial equator. A star crosses your meridian when the local sidereal time equals its right ascension.

```python
def transit_altitude(latitude, declination):
    return 90 - abs(latitude - declination)

print(transit_altitude(40, -16.716))  # Sirius
```

Check the result against [Sirius in the atlas](/stars/32349/). An altitude below zero means the star never rises at that latitude.
