# Project: Unicorn Balloon Pop - Implementation Plan

## **1. Executive Summary**

This project is an in-browser, camera-based AR game where up to 4 players control unicorn avatars using their body movements. The objective is to pop falling balloons using the horn on their avatar's head.

**Key Features:**

* **Multiplayer:** Supports 3-4 simultaneous players via webcam.
* **Control:** Hands-free. Players use body position to move and head/horn position to pop balloons.
* **Game Loop:** Lobby (Waiting) -> Countdown -> Gameplay (60s) -> Score Summary.
* **Platform:** Web Browser (Desktop/Laptop).

---

## **2. Technology Stack**

### **2.1. Core Dependencies**

* **Build Tool:** Vite (Vanilla JS or React/Vue wrapper).
* **Vision AI:** `@tensorflow/tfjs-core`, `@tensorflow/tfjs-converter`, `@tensorflow/tfjs-backend-webgl`, `@tensorflow-models/pose-detection`.
* *Model Selection:* **MoveNet MultiPose (Lightning)**.
* *Reasoning:* Optimized for speed (30+ FPS) and detecting up to 6 people.


* **Rendering Engine:** `pixi.js` (v8+).
* *Reasoning:* High-performance 2D sprite rendering (much faster than DOM manipulation or Three.js for 2D assets).


* **State Management:** Custom Finite State Machine (FSM) or lightweight store (Zustand/Redux).

### **2.2. Asset Requirements (2D "Paper Doll" System)**

* **Avatars:**
* **Head:** `HeadBase.png`, `Horn.png` (Separate sprite for scaling/depth).
* **Torso:** `Torso.png`.
* **Arms:** `UpperArm.png`, `LowerArm.png`, `Hand.png` (Glove/Hoof).
* **Legs:** `UpperLeg.png`, `LowerLeg.png`, `Foot.png` (Boot/Hoof).


* **Environment:** `Balloon.png` (Various colors), `Background.jpg` (Optional).
* **UI:** `StartButtonRing.png` (Texture for the virtual button).

---

## **3. Architecture & Data Flow**

1. **Input:** Raw Webcam Feed (1280x720, Mirrored).
2. **Vision Pipeline:** MoveNet detects 17 keypoints per person -> `Tracker` assigns stable IDs -> `Smoother` reduces jitter.
3. **Game Logic:** Updates Avatar positions -> Checks Collisions (Horn vs. Balloon) -> Updates Score/Timer.
4. **Rendering:** Pixi.js draws the video feed + Avatars + Balloons + UI Overlay.

---

## **4. Implementation Tasks**

### **Phase 1: Vision Infrastructure**

*Goal: Stable tracking of multiple people with persistent IDs.*

* **Task 1.1: Camera Manager**
* Initialize `navigator.mediaDevices.getUserMedia` with `{ video: { width: 1280, height: 720, facingMode: 'user' } }`.
* Create a hidden `<video>` element for processing.
* **Critical:** Do not render the video element to the DOM. Pass the video frame to a Pixi `Texture` so the AR overlay stays synced with the feed latency.


* **Task 1.2: Pose Detector**
* Load `MoveNet MultiPose Lightning`.
* Implement `detect()` loop. Filter poses with `score < 0.3`.


* **Task 1.3: ID Persistence & Smoothing**
* **Tracker:** Map new poses to old poses based on the minimum Euclidean distance of the `Nose` keypoint to prevent ID swapping.
* **Smoother:** Apply Linear Interpolation (Lerp) to keypoints: `currentX = previousX * 0.6 + newX * 0.4`.



### **Phase 2: The "Rigged" Avatar System**

*Goal: 2D "Paper Doll" characters that bend and move with the player.*

* **Task 2.1: Avatar Container**
* Create `RiggedAvatar` class extending `PIXI.Container`.
* It must hold sprites for: Head, Horn, Torso, L/R Upper/Lower Arms, L/R Hands, L/R Upper/Lower Legs, L/R Feet.


* **Task 2.2: Limb Mapping Logic**
* Implement `updateSegment(sprite, jointA, jointB)`:
* **Position:** Midpoint of `jointA` and `jointB`.
* **Rotation:** `Math.atan2(jointB.y - jointA.y, jointB.x - jointA.x)`.
* **Width:** Distance between joints.
* **Height:** Maintain aspect ratio.




* **Task 2.3: Body Part Rigging**
* **Torso:** Map `(L_Shoulder+R_Shoulder)/2` to `(L_Hip+R_Hip)/2`.
* **Horn:** Pin to `Nose`.
* *Rotation:* Match angle between `LeftEye` and `RightEye` (Head tilt).
* *Scale:* Based on `Eye-to-Eye` distance (Depth perception: closer = bigger).


* **Limbs:** Map standard pairs (Shoulder->Elbow, Elbow->Wrist, Hip->Knee, Knee->Ankle).
* **Extremities:** Pin Hands/Feet to Wrists/Ankles with rotation matching the lower limb.


* **Task 2.4: Z-Indexing**
* Layer Order (Bottom to Top): Back Limbs -> Torso -> Head -> Front Limbs -> Horn.



### **Phase 3: Game Mechanics**

*Goal: The rules of the game.*

* **Task 3.1: Balloon Manager**
* Spawn balloons at random X, top Y (-50).
* Fall speed increases slightly over time.
* Remove balloons that exit the bottom of the screen.


* **Task 3.2: Collision Detection**
* **Active Collider:** The Tip of the Horn.
* `HornTip = NosePos + (HornVector * ScaledLength)`.


* **Check:** Distance(HornTip, BalloonCenter) < BalloonRadius.
* **Action:** If collision -> Pop Balloon -> Add Score -> Play Sound -> Spawn Particle Effect.


* **Task 3.3: Game State Machine (FSM)**
* **States:**
1. `LOBBY`: Avatars active. Waiting for start.
2. `COUNTDOWN`: 3, 2, 1...
3. `PLAYING`: 60s Timer active. Balloons spawning. Scoring active.
4. `SUMMARY`: Game Over screen. Results display (10s).


* **Trigger:** Virtual "Start Button" in Lobby.
* *Logic:* Detect if a `Hand` or `Horn` stays within a screen-center "Hitbox" for 2 seconds.





### **Phase 4: UI & Polish**

*Goal: Visual feedback and user flow.*

* **Task 4.1: HUD Overlay (HTML/CSS)**
* **Top Center:** Timer (e.g., "00:59"). Red when < 10s.
* **Top Corners:** Team Score / Individual Scores.
* **Popups:** Floating "+1" text at pop location.


* **Task 4.2: Lobby UI**
* Instruction: "Stand Back & Raise Hand to Start".
* Visual Feedback: Progress ring animation on the virtual Start Button.


* **Task 4.3: Summary Screen**
* Display "TIME'S UP!".
* List: Player Avatar Head + Score.
* Auto-restart countdown.



---

## **5. Decisions & Constraints**

* **Mirroring:** The camera feed **must** be mirrored visually for the user (left is left), but raw coordinates from MoveNet are usually un-mirrored. Ensure the rendering logic handles this `scale.x = -1` transformation correctly.
* **Performance:**
* Target 30 FPS minimum on average laptop hardware.
* Use `requestAnimationFrame` for the game loop.
* Limit active balloons to ~20 to prevent garbage collection stutter.


* **Scaling:** All rendering must be relative to the video feed resolution (e.g., if video is 1280px wide but displayed at 640px, scale coordinates by 0.5).