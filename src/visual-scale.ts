/** World dimensions: athlete is 2.246 units tall. */
export const BALL_RADIUS = 0.195;
export const BALL_MODEL_RADIUS = 0.43;
export const ballRenderScale = (giant: boolean) =>
  giant ? 1.24 : BALL_RADIUS / BALL_MODEL_RADIUS;
