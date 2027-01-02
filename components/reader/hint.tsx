"use client";

import * as Tooltip from "@radix-ui/react-tooltip";
import { useCallback, useState, type ReactElement } from "react";
import s from "./reader.module.css";

export function Hint({label,children}:{label:string; children:ReactElement}) {
  const [dialog,setDialog] = useState<HTMLDialogElement|null>(null);
  // Tooltips inside a modal must render in its top layer, not behind the backdrop.
  const trigger = useCallback((node:HTMLElement|null)=>{
    if (node) setDialog(node.closest("dialog"));
  },[]);
  return <Tooltip.Root>
    <Tooltip.Trigger asChild aria-label={label} ref={trigger}>{children}</Tooltip.Trigger>
    <Tooltip.Portal container={dialog}>
      <Tooltip.Content className={s.hint} sideOffset={7} collisionPadding={10}>
        {label}<Tooltip.Arrow/>
      </Tooltip.Content>
    </Tooltip.Portal>
  </Tooltip.Root>;
}
