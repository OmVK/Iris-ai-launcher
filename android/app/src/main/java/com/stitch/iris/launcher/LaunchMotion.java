package com.stitch.iris.launcher;

final class LaunchMotion {
    private LaunchMotion() {}

    static int enterFor(String side) {
        if (side == null) return 0;
        switch (side) {
            case "bottom": return R.anim.gesture_in_bottom;
            case "top": return R.anim.gesture_in_top;
            case "left": return R.anim.gesture_in_left;
            case "right": return R.anim.gesture_in_right;
            case "center": return R.anim.gesture_in_center;
            default: return 0;
        }
    }
}
