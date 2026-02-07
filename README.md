# Unicorn Balloon Pop

A camera-based AR game where you play as a unicorn and pop balloons with your horn!

## Features
- Real-time pose detection using TensorFlow.js (MoveNet)
- AR overlay with Pixi.js
- Playable on desktop and mobile devices with a camera

## Prerequisites
- Node.js (v14 or higher recommended)
- A webcam

## Setup

1. **Clone the repository** (if you haven't already):
   ```bash
   git clone <repository-url>
   cd unicorn-balloon-pop
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

## Running the Game

1. **Start the development server**:
   ```bash
   npm run dev
   ```

2. **Open the game**:
   - The terminal will show the local URL (usually `http://localhost:5173/`).
   - Allow camera access when prompted by the browser.

## Building for Production

To create a production build:

```bash
npm run build
```

The output will be in the `dist` directory. You can preview the production build with:

```bash
npm run preview
```

## Troubleshooting
- **Camera not working?** Ensure your browser has permission to access the camera and that no other application is using it.
- **Performance issues?** Close other resource-heavy applications. MoveNet runs locally in the browser.
