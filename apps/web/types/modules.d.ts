declare module "d3-geo-projection" {
  import type { GeoRawProjection } from "d3-geo";
  export const geoMollweideRaw: GeoRawProjection;
  export const geoRobinsonRaw: GeoRawProjection;
  export const geoWinkel3Raw: GeoRawProjection;
  export function geoCylindricalEqualAreaRaw(parallel: number): GeoRawProjection;
}

declare module "*.css";
