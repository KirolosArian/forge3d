"use client";

import dynamic from "next/dynamic";

const CosmicCanvas = dynamic(() => import("./CosmicCanvas"), {
  ssr: false,
});

export default function GlobalStage() {
  return <CosmicCanvas />;
}
