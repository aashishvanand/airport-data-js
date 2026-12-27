/**
 * GeoJSON (RFC 7946) types and great-circle geometry for routes.
 * @internal
 */
/** `[longitude, latitude]`, in that order as GeoJSON requires. */
export type GeoJSONPosition = [longitude: number, latitude: number];
export interface GeoJSONPoint {
    type: 'Point';
    coordinates: GeoJSONPosition;
}
export interface GeoJSONLineString {
    type: 'LineString';
    coordinates: GeoJSONPosition[];
}
export interface GeoJSONMultiLineString {
    type: 'MultiLineString';
    coordinates: GeoJSONPosition[][];
}
export interface GeoJSONFeature<G, P> {
    type: 'Feature';
    geometry: G;
    properties: P;
}
export interface GeoJSONFeatureCollection<F> {
    type: 'FeatureCollection';
    features: F[];
}
interface LatLon {
    latitude: number;
    longitude: number;
}
/** Initial great-circle bearing from one point to another, in degrees clockwise from north [0, 360). */
export declare function initialBearing(from: LatLon, to: LatLon): number;
/**
 * Great-circle line between two points. A line that crosses the antimeridian is cut there
 * into a MultiLineString (RFC 7946 section 3.1.9), so maps do not draw it across the world.
 */
export declare function greatCircleGeometry(from: LatLon, to: LatLon): GeoJSONLineString | GeoJSONMultiLineString;
export {};
