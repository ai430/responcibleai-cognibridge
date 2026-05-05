import unittest
from datetime import datetime, timedelta, timezone

from coginebridge.interop import InteropLayer
from coginebridge.model import BusinessRecord, UpdateEvent
from coginebridge.systems import ServiceSystem


class InteropPrototypeTest(unittest.TestCase):
    def setUp(self) -> None:
        self.layer = InteropLayer()
        self.sws = ServiceSystem(name="SWS")
        self.shop = ServiceSystem(name="ShopEstablishment")
        self.factories = ServiceSystem(name="Factories")
        for system in (self.sws, self.shop, self.factories):
            self.layer.register_system(system)

        seed = BusinessRecord(
            ubid="UBID-123",
            address="10 Origin Lane",
            authorised_signatory="Alice Jones",
        )
        for system in (self.sws, self.shop, self.factories):
            system.seed_record(BusinessRecord(**seed.__dict__))

    def test_sws_update_propagates(self):
        self.sws.submit_direct_update("UBID-123", {"address": "24 New Market Road"})
        self.assertEqual(self.sws.get_record("UBID-123").address, "24 New Market Road")
        self.assertEqual(self.shop.get_record("UBID-123").address, "24 New Market Road")
        self.assertEqual(self.factories.get_record("UBID-123").address, "24 New Market Road")

    def test_department_update_propagates_to_sws(self):
        self.factories.submit_direct_update("UBID-123", {"authorised_signatory": "Brian Smith"})
        self.assertEqual(self.factories.get_record("UBID-123").authorised_signatory, "Brian Smith")
        self.assertEqual(self.sws.get_record("UBID-123").authorised_signatory, "Brian Smith")
        self.assertEqual(self.shop.get_record("UBID-123").authorised_signatory, "Brian Smith")

    def test_conflict_resolution_for_simultaneous_updates(self):
        timestamp = datetime.now(timezone.utc)
        event_sws = UpdateEvent.create(
            ubid="UBID-123",
            changes={"address": "24 New Market Road, Suite 5"},
            source_system="SWS",
            expected_version=self.sws.get_record("UBID-123").version,
            timestamp=timestamp,
        )
        event_factories = UpdateEvent.create(
            ubid="UBID-123",
            changes={"address": "24 New Market Road, Floor 2"},
            source_system="Factories",
            expected_version=self.factories.get_record("UBID-123").version,
            timestamp=timestamp,
        )
        self.layer.receive_update(event_sws)
        self.layer.receive_update(event_factories)

        # One of the updates should win consistently according to the configured conflict policy
        self.assertIn(self.sws.get_record("UBID-123").address, [
            "24 New Market Road, Suite 5",
            "24 New Market Road, Floor 2",
        ])
        self.assertEqual(self.shop.get_record("UBID-123").address, self.sws.get_record("UBID-123").address)

    def test_reconciliation_aligns_all_systems(self):
        self.sws.submit_direct_update("UBID-123", {"address": "24 New Market Road"})
        self.factories.submit_direct_update("UBID-123", {"authorised_signatory": "Brian Smith"})
        reconciliation_id = self.layer.reconcile_ubid("UBID-123", timestamp=datetime.now(timezone.utc) + timedelta(seconds=1))
        self.assertEqual(self.sws.get_record("UBID-123").address, self.shop.get_record("UBID-123").address)
        self.assertEqual(self.sws.get_record("UBID-123").authorised_signatory, self.factories.get_record("UBID-123").authorised_signatory)
        self.assertTrue(reconciliation_id in self.layer.request_traces)


if __name__ == "__main__":
    unittest.main()
