# JalSetu ML — Dataset Summary

- **Rows:** 6,536  (building×station-year)
- **Stations:** 49  |  Years: 0–2021
- **Real rainfall rows:** 6,528

## Feature distributions (after cleaning)

```
                        mean     std     min      50%      max
lat                    20.83    5.42    8.52    20.93    31.63
lon                    79.32    5.51   70.80    77.75    93.94
rainfall_mm          1311.88  734.34  150.00  1098.20  5106.80
seasonality_index       0.71    0.13    0.33     0.72     1.00
total_area_m2         126.27   81.75   23.00   108.20   714.70
runoff_coeff_C          0.81    0.08    0.50     0.80     0.90
first_flush_pct        12.17    1.53    7.00    12.40    14.90
soil_k_mmhr             1.80    2.94    0.01     0.69    15.00
gw_depth_m              9.77    3.95    3.00     9.10    32.10
slope_pct               4.01    2.47    0.10     3.60    12.40
population             19.69   21.70    2.00    14.00   194.00
lpcd                  118.24   67.55   30.00   135.00   340.00
dry_months              6.08    1.94    1.00     6.00    10.00
roof_age_yr            17.04   10.34    0.04    16.74    34.93
physics_harvest_m3    106.89   71.81    2.90    85.43   275.20
observed_harvest_m3    89.81   60.96    2.08    70.75   232.01
deviation_pct         -16.13    6.08  -32.47   -16.09    -1.60
recharge_score         59.12   11.54   27.50    60.00    87.50
year                 2010.54   70.56    0.00  2013.00  2021.00
```

## Categorical levels

```
{'district': 49, 'state': 23, 'region': 8, 'roof_material': 8, 'soil_type': 7, 'building_type': 6, 'structure_label': 3, 'rain_source': 2}
```

## Structure label balance

```
{'percolation_pit': 0.531, 'storage_tank': 0.446, 'recharge_trench': 0.023}
```

## Cleaning summary

- **coerce dtype + unit check (mm, m², m, m³)**: continuous → float64, categorical → string; units verified against config
- **impute 969 missing cells**: continuous → median; categorical → mode; per-column map: {'first_flush_pct': 88, 'soil_k_mmhr': 93, 'gw_depth_m': 106, 'slope_pct': 81, 'population': 100, 'dry_months': 125, 'roof_age_yr': 92}
- **clip out-of-range to documented ranges**: rainfall_mm:8
- **winsorize at Tukey 1.5×IQR fence**: deviation_pct:29; observed_harvest_m3:431; physics_harvest_m3:439; recharge_score:27
- **flag at 1.5×IQR fence, retained as-is**: first_flush_pct:17; gw_depth_m:134; population:436; rainfall_mm:592; runoff_coeff_C:442; slope_pct:85; soil_k_mmhr:770; total_area_m2:511
- **coords / discrete codes excluded**: dry_months, lat, lon, lpcd, year — India-wide coordinates and IS:1172 codes are not statistical outliers by design
- **deduplicate on site_id**: removed 0 duplicate key rows
- **non-positive harvest guard**: clipped 0 non-positive observed_harvest rows to 0.05 m³; total rows 6536