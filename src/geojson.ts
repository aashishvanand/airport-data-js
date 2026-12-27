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

const RAD = Math.PI / 180;
/** Longest gap between two points of a route line, in degrees of arc (~111 km). */
const MAX_STEP_DEG = 1;

/** Rounds to 6 decimals (~0.1 m). */
function round6(value: number): number {
    return Math.round(value * 1e6) / 1e6;
}

/** Initial great-circle bearing from one point to another, in degrees clockwise from north [0, 360). */
export function initialBearing(from: LatLon, to: LatLon): number {
    const lat1 = from.latitude * RAD;
    const lat2 = to.latitude * RAD;
    const dLon = (to.longitude - from.longitude) * RAD;
    const y = Math.sin(dLon) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
    // The outer modulo turns a tiny negative angle, which rounds up to 360, into 0.
    return ((Math.atan2(y, x) / RAD) + 360) % 360;
}

/** Points along the great circle, both ends included, at most about 1 degree of arc apart. */
function greatCirclePoints(from: LatLon, to: LatLon): GeoJSONPosition[] {
    const vector = ({ latitude, longitude }: LatLon): [number, number, number] => [
        Math.cos(latitude * RAD) * Math.cos(longitude * RAD),
        Math.cos(latitude * RAD) * Math.sin(longitude * RAD),
        Math.sin(latitude * RAD),
    ];
    const a = vector(from);
    const b = vector(to);
    const cross = Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
    const angle = Math.atan2(cross, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
    const sinAngle = Math.sin(angle);
    // Exact antipodes have no single shortest path, so they get a plain line.
    const steps = sinAngle < 1e-9 ? 1 : Math.max(1, Math.ceil(angle / RAD / MAX_STEP_DEG));

    const points: GeoJSONPosition[] = [[from.longitude, from.latitude]];
    for (let i = 1; i < steps; i++) {
        const f = i / steps;
        const wa = Math.sin((1 - f) * angle) / sinAngle;
        const wb = Math.sin(f * angle) / sinAngle;
        const [x, y, z] = [wa * a[0] + wb * b[0], wa * a[1] + wb * b[1], wa * a[2] + wb * b[2]];
        points.push([Math.atan2(y, x) / RAD, Math.atan2(z, Math.hypot(x, y)) / RAD]);
    }
    points.push([to.longitude, to.latitude]);
    return points;
}

/**
 * Great-circle line between two points. A line that crosses the antimeridian is cut there
 * into a MultiLineString (RFC 7946 section 3.1.9), so maps do not draw it across the world.
 */
export function greatCircleGeometry(from: LatLon, to: LatLon): GeoJSONLineString | GeoJSONMultiLineString {
    const points = greatCirclePoints(from, to);
    const lines: GeoJSONPosition[][] = [[]];
    const add = (lon: number, lat: number): void => {
        lines[lines.length - 1].push([round6(lon), round6(lat)]);
    };
    add(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) {
        const [lon0, lat0] = points[i - 1];
        const [lon1, lat1] = points[i];
        if (Math.abs(lon1 - lon0) > 180) {
            const edge = lon0 > 0 ? 180 : -180;
            const unwrapped = lon1 + 2 * edge;
            const lat = lat0 + (lat1 - lat0) * (edge - lon0) / (unwrapped - lon0);
            if (lon0 !== edge) add(edge, lat);
            lines.push([]);
            if (lon1 !== -edge) add(-edge, lat);
        }
        add(lon1, lat1);
    }
    // An airport exactly on the antimeridian leaves a piece with a single point.
    const pieces = lines.filter(line => line.length > 1);
    return pieces.length === 1
        ? { type: 'LineString', coordinates: pieces[0] }
        : { type: 'MultiLineString', coordinates: pieces };
}
