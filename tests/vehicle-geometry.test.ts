import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { makeVehicle, makeAircraft } from "../src/vehicles.ts";

test("vehicles retain rolling X-axis wheel assemblies within the mobile draw budget", () => {
  for (const variant of ["sport", "truck", "van"] as const) {
    const root = makeVehicle(variant);
    const wheels = root.children.filter((o) => o.name === "wheel");
    assert.equal(wheels.length, 4);
    let meshes = 0;
    root.traverse((o) => {
      if (o instanceof T.Mesh) {
        meshes++;
        assert.ok(o.geometry.getAttribute("normal"));
      }
    });
    assert.ok(meshes <= 10, `${variant} has ${meshes} draw calls`);
    const wheel = wheels[0]!;
    const before = new T.Box3().setFromObject(wheel);
    wheel.rotation.x = Math.PI / 2;
    const after = new T.Box3().setFromObject(wheel);
    assert.ok(
      Math.abs(
        before.getSize(new T.Vector3()).y - after.getSize(new T.Vector3()).y,
      ) < 0.01,
    );
  }
});

test("aircraft fuselage normals face outward rather than hiding the shell", () => {
  const aircraft = makeAircraft();
  const hull = aircraft.children[0] as T.Mesh;
  const positions = hull.geometry.getAttribute("position");
  const normals = hull.geometry.getAttribute("normal");
  // The hull is the first baked part, before wings and engine nacelles.
  for (let i = 0; i < 16 * 6 * 6; i++) {
    const radial =
      positions.getX(i) * normals.getX(i) + positions.getY(i) * normals.getY(i);
    assert.ok(
      radial > 0,
      "fuselage normal must face away from the flight axis",
    );
  }
});
