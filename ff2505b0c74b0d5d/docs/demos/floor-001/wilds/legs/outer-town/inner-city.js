// 外城和內城相接的地方，全部寫在這裡。內城是另一個人的作品；以後換一座，只改這個檔和 map.js 的路起點。
import { distance } from '../../lib/math.js';
import { SPOTS, groundHeight } from '../../terrain/land.js';

export const PLAZA = { x: 0, y: -3500 }; // 廣場中央：整點的鐘聲從這裡傳來，內城的牆也以這裡為圓心
export const POSTERN = SPOTS.postern; // 便門：外城這條路的起點，也是牆上唯一的開口
export const STREET_HEADING = Math.atan2(POSTERN.ty, POSTERN.tx); // 便門外第一條街朝哪個方向
export const GROUND = groundHeight(POSTERN.x, POSTERN.y); // 便門腳下的地面多高
export const WALL_RADIUS = distance(PLAZA, POSTERN); // 牆離廣場多遠
export const BAND = { x: POSTERN.x + 14, y: POSTERN.y - 14 }; // 牆那邊的樂隊
export const isInside = (x, y, margin = 0) => Math.hypot(x - PLAZA.x, y - PLAZA.y) < WALL_RADIUS + margin;
export const WHY_CLOSED = '便門只出不進。要進內城，從廣場那邊走。';
