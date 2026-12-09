// A biblioteca de assets espera o Three.js (com RoundedBoxGeometry) em window.THREE.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
window.THREE = { ...THREE, RoundedBoxGeometry };
