import test from "node:test";
import assert from "node:assert/strict";
import {needsForecastPackages} from "./forecast-request.js";
test("initial lightweight plan and non-forecast edits do not download pandas",()=>{
  assert.equal(needsForecastPackages("/api/demo?include_forecast=0"),false);
  assert.equal(needsForecastPackages("/api/home?include_forecast=0"),false);
  assert.equal(needsForecastPackages("/api/home",{action:"save"}),false);
  assert.equal(needsForecastPackages("/api/home",{action:"delete"}),false);
  assert.equal(needsForecastPackages("/api/demo",{action:"restore"}),false);
  assert.equal(needsForecastPackages("/api/home/trial",{}),false);
});
test("forecast, report, advisor and CSV import load the unchanged forecast dependencies",()=>{
  assert.equal(needsForecastPackages("/api/demo?include_forecast=1"),true);
  assert.equal(needsForecastPackages("/api/demo"),true);
  assert.equal(needsForecastPackages("/api/home",{action:"csv"}),true);
  assert.equal(needsForecastPackages("/api/demo",{action:"advisor"}),true);
  assert.equal(needsForecastPackages("/api/home/chat",{question:"bill"}),true);
});
