export class Utils {
    static getDistance(p1, p2) {
        return Math.hypot(p2.x - p1.x, p2.y - p1.y);
    }

    static getAngle(p1, p2) {
        return Math.atan2(p2.y - p1.y, p2.x - p1.x);
    }

    static lerp(start, end, amt) {
        return (1 - amt) * start + amt * end;
    }
}
