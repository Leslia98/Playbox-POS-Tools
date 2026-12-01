import json
from pathlib import Path
import re
import tempfile
import unittest
from zipfile import ZipFile

from package import STORES, load_bindings, write_packages


class StorePackageTest(unittest.TestCase):
    def setUp(self):
        self.rows = [{"store": store, "sheet": "synthetic_sheet_" + str(i), "tab": i}
                     for i, store in enumerate(STORES)]
        self.url = "https://script.google.com/macros/s/synthetic-deployment/exec"

    def configs(self):
        return load_bindings(self.rows, self.url, "https://shop.example", "https://preview.example")

    def test_private_imports(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            configs = self.configs()
            names = list(write_packages(configs, root))
            self.assertEqual(names, list(write_packages(configs, root)))
            self.assertEqual(len(names), 3)
            for store, name in zip(STORES, names):
                with ZipFile(name) as archive:
                    self.assertEqual(len(archive.infolist()), 1)
                    script = archive.read(archive.infolist()[0]).decode()
                    preset = json.loads(re.search(r"^    const preset = (.+);$", script, re.M).group(1))
                    self.assertEqual(preset, configs[store])
                    self.assertNotIn("synthetic_sheet_"+str((STORES.index(store)+1)%3), script)
            names[-1].write_bytes(b"existing file")
            with self.assertRaises(ValueError):
                write_packages(configs, root)
            self.assertEqual(names[-1].read_bytes(), b"existing file")

    def test_duplicate_and_bad_binding(self):
        for key in ["store", "sheet"]:
            original = dict(self.rows[1])
            self.rows[1][key] = self.rows[0][key]
            with self.assertRaises(ValueError):
                self.configs()
            self.rows[1] = original
        self.rows[0]["tab"] = True
        with self.assertRaises(ValueError):
            self.configs()
        self.rows[0]["tab"] = 0
        self.url = "https://script.google.com/macros/s/synthetic/dev"
        with self.assertRaises(ValueError):
            self.configs()


if __name__ == "__main__":
    unittest.main()
