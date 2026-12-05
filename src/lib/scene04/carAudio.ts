/** Scene 04 state for the sound, written by the live car scene each time it draws a frame (no three.js here, so the sound stays light).
 *  frame: film frame (0 … frames-1, 24 fps film); speed: the car's speed in the film at that frame (m/s);
 *  gap: camera distance to the car (m; under ~3 m the camera is inside the cabin); height: camera height (m); garage: 1 once past the barrier. */
export const carAudio = { frame: 0, speed: 0, gap: 0, height: 0, garage: 0, ready: false };
