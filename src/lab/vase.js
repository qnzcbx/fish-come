import * as T from "three";
import { bouquet } from "../objects/keepsakes";

// 与窗台共用花瓶和花束，标本室只提供独立的黄铜材质。
export function arrange() {
  const brass = new T.MeshStandardMaterial({ color: 0xbe9d52, metalness: 0.6 });
  return bouquet(new T.Group(), { brass }, 0, 0, 0);
}
