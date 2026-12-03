import test from "node:test"
import assert from "node:assert/strict"
import {
  initialState, pushNotification, dismissNotification, clearNotifications, expireNotifications,
} from "../src/interactive/state.js"
import { createWidgets, renderAll } from "../src/interactive/widgets.js"
import { Grid } from "../src/interactive/grid.js"
import { computeRegions } from "../src/interactive/layout.js"

test("notifications are additive, capped, and reversible", () => {
  const base = initialState()
  assert.deepEqual(base.notifications, [])
  let s = pushNotification(base, { id: "a", text: "hello", level: "info", at: 1000, ttl: 5000 })
  assert.equal(s.notifications[0].id, "a")
  assert.equal(base.notifications.length, 0)
  s = pushNotification(s, { id: "b", text: "world", level: "error", at: 1000, ttl: 100 })
  assert.equal(s.notifications[0].id, "b")
  s = expireNotifications(s, 1200)
  assert.deepEqual(s.notifications.map((n) => n.id), ["a"])
  s = dismissNotification(s, "a")
  assert.deepEqual(s.notifications, [])
  s = clearNotifications(pushNotification(s, { id: "c", text: "x", at: 1000 }))
  assert.deepEqual(s.notifications, [])
})

test("notification popup renders inside transcript with a close target", () => {
  const state = pushNotification(initialState(), {
    id: "toast-1", text: "LIMITLESS ARMED", level: "spicy", at: 1000, ttl: 5000,
  })
  const regions = computeRegions(100, 24)
  const grid = new Grid(100, 24)
  const widgets = renderAll(createWidgets(), grid, regions, state)
  assert.ok(widgets.notifications.rects.length >= 1)
  const rect = widgets.notifications.rects[0]
  assert.ok(rect.x >= regions.transcript.x && rect.x + rect.w <= regions.transcript.x + regions.transcript.w)
  assert.ok(rect.y >= regions.transcript.y && rect.y + rect.h <= regions.transcript.y + regions.transcript.h)
  const hit = widgets.notifications.hitTest(rect.x + rect.w - 3, rect.y)
  assert.deepEqual(hit, { widget: "notificationClose", id: "toast-1" })
})
