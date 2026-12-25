<?php
/**
 * Who may read past the free preview, and how long the preview is.
 */
class AccessTest extends CB_Unit_Test {
  private function book( $id, $mode = null ) {
    $GLOBALS['wp']['post_meta'][ $id ]['_corporate_book_data'] = null === $mode ? array() : array( 'subscription' => $mode );
    return $id;
  }

  public function test_book_follows_global_lock_unless_it_overrides() {
    $cb = Corporate_Book::get_instance();
    $this->assertFalse( $cb->book_is_locked( $this->book( 1 ) ) );
    $this->assertTrue( $cb->book_is_locked( $this->book( 2, 'required' ) ) );
    $this->settings( array( 'subscription_enable' => 'true' ) );
    $this->assertTrue( $cb->book_is_locked( $this->book( 3 ) ) );
    $this->assertFalse( $cb->book_is_locked( $this->book( 4, 'free' ) ) );
  }

  public function test_free_until_a_date_opens_the_book_for_everyone_until_that_day() {
    $cb = Corporate_Book::get_instance();
    $this->settings( array( 'subscription_enable' => 'true' ) );
    $today     = gmdate( 'Y-m-d' );
    $tomorrow  = gmdate( 'Y-m-d', time() + DAY_IN_SECONDS );
    $yesterday = gmdate( 'Y-m-d', time() - DAY_IN_SECONDS );
    $open      = $this->book( 1, 'until' );
    $GLOBALS['wp']['post_meta'][ $open ]['_corporate_book_data']['free_until'] = $tomorrow;
    $this->assertFalse( $cb->book_is_locked( $open ) );
    $this->assertSame( $tomorrow, $cb->free_until( $open ) );
    $this->assertTrue( $cb->book_is_locked( $open, true ), 'the PDF is still protected during the free days' );
    $GLOBALS['wp']['post_meta'][ $open ]['_corporate_book_data']['free_until'] = $today;
    $this->assertFalse( $cb->book_is_locked( $open ), 'free through the whole last day' );
    $GLOBALS['wp']['post_meta'][ $open ]['_corporate_book_data']['free_until'] = $yesterday;
    $this->assertTrue( $cb->book_is_locked( $open ), 'after the last free day the lock is back' );
    $this->assertSame( '', $cb->free_until( $open ) );
    $GLOBALS['wp']['post_meta'][ $open ]['_corporate_book_data']['free_until'] = 'soon';
    $this->assertTrue( $cb->book_is_locked( $open ), 'a bad date frees nothing' );
  }

  public function test_site_wide_free_reading_until_a_date() {
    $cb = Corporate_Book::get_instance();
    $this->settings( array( 'subscription_enable' => 'true', 'subscription_free_until' => gmdate( 'Y-m-d', time() + 3 * DAY_IN_SECONDS ) ) );
    $this->assertFalse( $cb->book_is_locked( $this->book( 1 ) ) );
    $this->assertFalse( $cb->book_is_locked( $this->book( 2, 'required' ) ), 'the promotion opens every book' );
    $this->settings( array( 'subscription_enable' => 'true', 'subscription_free_until' => gmdate( 'Y-m-d', time() - DAY_IN_SECONDS ) ) );
    $this->assertTrue( $cb->book_is_locked( $this->book( 3 ) ) );
  }

  /** A published book; $days_ago says when. */
  private function published( $id, $days_ago, $data = array() ) {
    $GLOBALS['wp']['posts'][ $id ] = array( 'title' => 'B', 'status' => 'publish', 'date' => gmdate( 'Y-m-d', time() - $days_ago * DAY_IN_SECONDS ) );
    $GLOBALS['wp']['post_meta'][ $id ]['_corporate_book_data'] = $data;
    return $id;
  }

  public function test_new_books_are_free_for_the_first_days_and_then_lock_by_themselves() {
    $cb = Corporate_Book::get_instance();
    $this->settings( array( 'subscription_enable' => 'true', 'subscription_free_days' => 7 ) );
    $this->assertFalse( $cb->book_is_locked( $this->published( 1, 0 ) ), 'free on the day it is published' );
    $this->assertSame( gmdate( 'Y-m-d', time() + 6 * DAY_IN_SECONDS ), $cb->free_until( 1 ), 'the publish day is day 1 of 7' );
    $this->assertFalse( $cb->book_is_locked( $this->published( 2, 6 ) ), 'day 7 is still free' );
    $this->assertSame( gmdate( 'Y-m-d' ), $cb->free_until( 2 ) );
    $this->assertTrue( $cb->book_is_locked( $this->published( 3, 7 ) ), 'day 8 is locked' );
    $this->assertSame( gmdate( 'Y-m-d', time() - DAY_IN_SECONDS ), $cb->free_until( 3, true ), 'the editor can say when it ended' );
    $this->assertTrue( $cb->book_is_locked( 1, true ), 'the PDF is protected from the first day' );
    $this->settings( array( 'subscription_enable' => 'true' ) );
    $this->assertTrue( $cb->book_is_locked( 1 ), 'off unless the setting is on' );
  }

  public function test_a_book_can_have_its_own_free_days() {
    $cb = Corporate_Book::get_instance();
    $this->settings( array( 'subscription_enable' => 'true', 'subscription_free_days' => 2 ) );
    $this->assertFalse( $cb->book_is_locked( $this->published( 1, 9, array( 'subscription' => 'days', 'free_days' => '10' ) ) ) );
    $this->assertTrue( $cb->book_is_locked( $this->published( 2, 10, array( 'subscription' => 'days', 'free_days' => '10' ) ) ) );
    $this->assertFalse( $cb->book_is_locked( $this->published( 3, 6, array( 'subscription' => 'days' ) ) ), '7 days when no number was saved' );
    $this->assertTrue( $cb->book_is_locked( $this->published( 4, 0, array( 'subscription' => 'required' ) ) ), 'subscribers only from the start' );
    $this->published( 5, 0, array( 'subscription' => 'days', 'free_days' => '10' ) );
    $GLOBALS['wp']['posts'][5]['status'] = 'draft';
    $this->assertSame( '', $cb->free_until( 5 ), 'the days start when the book is published' );
  }

  public function test_a_typed_last_free_day_counts_without_touching_the_choice_above_it() {
    $cb = Corporate_Book::get_instance();
    $this->settings( array( 'subscription_enable' => 'true' ) );
    $day = gmdate( 'Y-m-d', time() + 6 * DAY_IN_SECONDS );
    foreach ( array( 'global', 'default', 'until' ) as $i => $mode ) {
      $this->assertSame( $day, $cb->free_until( $this->published( 10 + $i, 90, array( 'subscription' => $mode, 'free_until' => $day ) ) ), $mode );
    }
    $this->assertTrue( $cb->book_is_locked( $this->published( 20, 90, array( 'subscription' => 'required', 'free_until' => $day ) ) ) );
  }

  public function test_free_tag_marks_books_everyone_can_read_while_others_are_locked() {
    $cb = Corporate_Book::get_instance();
    $this->settings( array( 'subscription_enable' => 'true' ) );
    $this->assertTrue( $cb->is_free( $this->published( 1, 90, array( 'subscription' => 'free' ) ) ) );
    $this->assertTrue( $cb->is_free( $this->published( 2, 0, array( 'subscription' => 'days', 'free_days' => '7' ) ) ) );
    $this->assertFalse( $cb->is_free( $this->published( 3, 90 ) ) );
    $this->settings( array( 'subscription_enable' => 'false' ) );
    $this->assertFalse( $cb->is_free( $this->published( 4, 90 ) ), 'no tag on every cover when nothing is locked' );
  }

  public function test_a_free_account_can_open_more_pages() {
    $cb = Corporate_Book::get_instance();
    $this->settings( array( 'subscription_preview_percent' => 10, 'subscription_preview_member' => 25 ) );
    $this->assertSame( 4, $cb->preview_pages( 40 ) );
    $this->assertSame( 10, $cb->preview_pages( 40, true ) );
    $this->sign_in( 7, array( 'cb_reader' ) );
    $this->assertSame( 10, $cb->preview_pages( 40 ) );
    $this->settings( array( 'subscription_preview_percent' => 10, 'subscription_preview_member' => '' ) );
    $this->assertSame( 4, $cb->preview_pages( 40 ), 'the same as guests when empty' );
  }

  public function test_guests_on_one_network_each_get_their_own_free_pages() {
    $_SERVER['REMOTE_ADDR'] = '10.0.0.1';
    $this->assertSame( 21, Corporate_Book_Window::reader_start( 5, 21, true ) );
    $first = $_COOKIE;
    $this->assertSame( 21, Corporate_Book_Window::reader_start( 5, 3, true ), 'the same reader keeps the first free pages' );
    $_COOKIE = array(); // another person behind the same address
    $this->assertSame( 0, Corporate_Book_Window::reader_start( 5 ) );
    $this->assertSame( 3, Corporate_Book_Window::reader_start( 5, 3, true ) );
    $_COOKIE = $first;
    $this->assertSame( 21, Corporate_Book_Window::reader_start( 5 ) );
    $this->assertSame( 0, Corporate_Book_Window::reader_start( 6 ), 'each book has its own' );
  }

  public function test_looking_at_a_page_does_not_use_up_the_free_pages() {
    $this->assertSame( 9, Corporate_Book_Window::reader_start( 5, 9 ) );
    $this->assertSame( 0, Corporate_Book_Window::reader_start( 5 ), 'only sending the pages does' );
  }

  public function test_an_edited_cookie_is_ignored() {
    Corporate_Book_Window::reader_start( 5, 21, true );
    $_COOKIE['cb_free'] = str_replace( '5-21', '5-30', $_COOKIE['cb_free'] );
    $this->assertSame( 0, Corporate_Book_Window::reader_start( 5 ) );
    $_COOKIE['cb_free'] = array( 'x' );
    $this->assertSame( 0, Corporate_Book_Window::reader_start( 5 ) );
  }

  public function test_signing_in_or_out_keeps_the_same_free_pages() {
    Corporate_Book_Window::reader_start( 5, 21, true );
    $this->sign_in( 8, array( 'cb_reader' ) );
    $this->assertSame( 21, Corporate_Book_Window::reader_start( 5, 1, true ) );
    $_COOKIE = array(); // the same account on another device
    $this->assertSame( 21, Corporate_Book_Window::reader_start( 5, 1, true ) );
    $GLOBALS['wp']['user'] = null;
    $this->assertSame( 21, Corporate_Book_Window::reader_start( 5, 1, true ), 'after signing out' );
  }

  public function test_clearing_cookies_does_not_collect_the_whole_book() {
    $_SERVER['REMOTE_ADDR'] = '10.0.0.2';
    $got = array();
    foreach ( array( 5, 9, 13, 17, 21, 25, 29 ) as $page ) {
      $_COOKIE = array();
      $got[]   = Corporate_Book_Window::reader_start( 5, $page, true );
    }
    $this->assertSame( array( 5, 9, 13, 17, 21, 1, 1 ), $got );
    $_COOKIE = array();
    $this->assertSame( 9, Corporate_Book_Window::reader_start( 5, 9, true ), 'a page link others already used keeps working' );
  }

  public function test_page_links_name_the_starting_page() {
    $_GET = array( 'cb_from' => '20' );
    $this->assertSame( 20, Corporate_Book_Window::shared_start( 7 ) );
    $_GET = array( 'cb_from' => 'abc' );
    $this->assertSame( 0, Corporate_Book_Window::shared_start( 7 ) );
    $_GET = array();
    $this->assertSame( 0, Corporate_Book_Window::shared_start( 7 ) );
  }

  public function test_guest_reads_only_the_preview_of_a_locked_book() {
    $this->settings( array( 'subscription_enable' => 'true' ) );
    $this->assertFalse( Corporate_Book::get_instance()->user_has_access( $this->book( 1 ) ) );
    $this->assertTrue( Corporate_Book::get_instance()->user_has_access( $this->book( 2, 'free' ) ) );
  }

  public function test_signed_in_reader_without_subscription_gets_preview() {
    $this->settings( array( 'subscription_enable' => 'true', 'subscription_roles' => 'cb_member' ) );
    $this->sign_in( 7, array( 'cb_reader' ) );
    $this->assertFalse( Corporate_Book::get_instance()->user_has_access( $this->book( 1 ) ) );
  }

  public function test_member_role_paid_days_and_editors_get_the_full_book() {
    $this->settings( array( 'subscription_enable' => 'true', 'subscription_roles' => 'cb_member' ) );
    $cb = Corporate_Book::get_instance();
    $this->sign_in( 7, array( 'cb_member' ) );
    $this->assertTrue( $cb->user_has_access( $this->book( 1 ) ) );
    $this->sign_in( 8, array( 'cb_reader' ) );
    update_user_meta( 8, Corporate_Book_Account::UNTIL, time() + DAY_IN_SECONDS );
    $this->assertTrue( $cb->user_has_access( 1 ) );
    $this->sign_in( 9, array( 'editor' ), array( 'edit_post' ) );
    $this->assertTrue( $cb->user_has_access( 1 ) );
  }

  public function test_expired_subscription_gets_preview_again() {
    $this->settings( array( 'subscription_enable' => 'true' ) );
    $this->sign_in( 8, array( 'cb_reader' ) );
    update_user_meta( 8, Corporate_Book_Account::UNTIL, time() - 60 );
    $this->assertFalse( Corporate_Book::get_instance()->user_has_access( $this->book( 1 ) ) );
  }

  public function test_filter_can_decide_who_is_subscribed() {
    $this->settings( array( 'subscription_enable' => 'true' ) );
    $this->sign_in( 8, array( 'cb_reader' ) );
    add_filter( 'corporate_book_user_is_subscribed', function () {
      return true;
    } );
    $this->assertTrue( Corporate_Book::get_instance()->user_has_access( $this->book( 1 ) ) );
  }

  #[PHPUnit\Framework\Attributes\DataProvider('preview_cases')]
  public function test_preview_page_count( $percent, $pages, $expected ) {
    $this->settings( array( 'subscription_preview_percent' => $percent ) );
    $this->assertSame( $expected, Corporate_Book::get_instance()->preview_pages( $pages ) );
  }

  public static function preview_cases() {
    return array(
      'ten percent of 20'        => array( 10, 20, 2 ),
      'rounds up'                => array( 10, 21, 3 ),
      'tiny book still 1 page'   => array( 10, 3, 1 ),
      'empty book still 1 page'  => array( 10, 0, 1 ),
      'whole book at 100 percent'=> array( 100, 40, 40 ),
    );
  }
}
