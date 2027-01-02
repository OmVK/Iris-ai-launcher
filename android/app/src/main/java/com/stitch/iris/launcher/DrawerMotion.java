package com.stitch.iris.launcher;

final class DrawerMotion {
    private static final float STEP = 1f / 240f;

    private float stiffness = 260f;
    private float damping = 22f;
    private float mass = 0.92f;

    float position;
    float velocity;

    void setSpring(float nextStiffness, float nextDamping, float nextMass) {
        stiffness = nextStiffness;
        damping = nextDamping;
        mass = nextMass;
    }

    void advance(float target, float seconds) {
        float left = Math.min(0.032f, Math.max(0.001f, seconds));
        while (left > 0f) {
            float h = Math.min(STEP, left);
            left -= h;
            velocity += ((-stiffness * (position - target) - damping * velocity) / mass) * h;
            position += velocity * h;
        }
    }

    boolean arrived(float target, boolean opening) {
        if (opening ? position <= target : position >= target) return true;
        return Math.abs(position - target) < 0.4f && Math.abs(velocity) < 1.5f;
    }

    static boolean opens(float along, float velocity) {
        if (velocity < -0.25f) return false;
        return along > 38f || (velocity > 0.2f && along > 14f);
    }

    static String swipe(float dx, float dy) {
        boolean sideways = Math.abs(dx) > Math.abs(dy);
        if (Math.max(Math.abs(dx), Math.abs(dy)) < (sideways ? 14f : 8f)) return null;
        if (sideways) return dx > 0 ? "swipe_right" : "swipe_left";
        return dy > 0 ? "swipe_down" : "swipe_up";
    }

    static boolean closes(float dx, float dy) {
        return dx > 50f && dx > Math.abs(dy) * 1.5f;
    }
}
