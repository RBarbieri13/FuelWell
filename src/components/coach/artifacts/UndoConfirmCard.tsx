"use client";

import type { ArtifactCardProps } from "./contract";
import { CoachReceipt } from "./card-family";
import { describeUndo } from "./undo-receipt";

type UndoConfirmArtifact = {
  id: string;
  type: "undo_confirm";
  label: string;
};

/** The receipt after an Undo says what happened in words, on the muted reversed line. */
export function UndoConfirmCard({ artifact }: ArtifactCardProps<UndoConfirmArtifact>) {
  const label = artifact.label || "last action";
  const { title, detail, struck } = describeUndo(label);
  return <CoachReceipt label={`Undone: ${label}`} done={false} title={title} detail={detail} struck={struck} />;
}
