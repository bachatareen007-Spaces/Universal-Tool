import React from "react";
import { Composition, type CalculateMetadataFunction } from "remotion";
import { buildDemoProject } from "../lib/demo";
import { totalFrames } from "../lib/script";
import { dimensionsFor } from "../lib/styles";
import type { VideoProps } from "../lib/types";
import { UniversalVideo } from "./Main";

export const calculateMetadata: CalculateMetadataFunction<VideoProps> = ({ props }) => {
  const { width, height } = dimensionsFor(props.project.style.aspect);
  return {
    durationInFrames: totalFrames(props.project),
    fps: props.project.fps,
    width,
    height,
  };
};

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="UniversalVideo"
      component={UniversalVideo}
      durationInFrames={300}
      fps={30}
      width={1920}
      height={1080}
      defaultProps={{ project: buildDemoProject(), assetBase: "" } as VideoProps}
      calculateMetadata={calculateMetadata}
    />
  );
};
