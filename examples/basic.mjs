import {parseScientificNames} from "specimen-scientific-name-parser";

const label = "ID: Carabus cf. auratus (Example, 1901)\r\nP. machaon";
console.log(JSON.stringify(parseScientificNames(label), null, 2));
