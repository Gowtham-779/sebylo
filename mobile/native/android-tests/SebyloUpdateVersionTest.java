package com.sebylo.app;
import org.junit.Test;
import static org.junit.Assert.*;

public class SebyloUpdateVersionTest {
    @Test public void reviewVersionsCompareNumerically() {
        assertTrue(SebyloUpdatePlugin.compare(SebyloUpdatePlugin.version("v3.0.0-review.10"), SebyloUpdatePlugin.version("3.0.0-review.9")) > 0);
        assertEquals(0, SebyloUpdatePlugin.compare(SebyloUpdatePlugin.version("v3.0.0-review.9"), SebyloUpdatePlugin.version("3.0.0-review.9")));
        assertTrue(SebyloUpdatePlugin.compare(SebyloUpdatePlugin.version("3.0.0-review.8"), SebyloUpdatePlugin.version("3.0.0-review.9")) < 0);
    }
    @Test public void stableAndMajorVersionsCompareCorrectly() {
        assertTrue(SebyloUpdatePlugin.compare(SebyloUpdatePlugin.version("v3.0.0"), SebyloUpdatePlugin.version("3.0.0-review.9")) > 0);
        assertTrue(SebyloUpdatePlugin.compare(SebyloUpdatePlugin.version("v4.0.0-review.1"), SebyloUpdatePlugin.version("3.0.0")) > 0);
        assertNull(SebyloUpdatePlugin.version("other-app-v9"));
        assertNull(SebyloUpdatePlugin.version("v999999999999999999999.0.0"));
    }
}
