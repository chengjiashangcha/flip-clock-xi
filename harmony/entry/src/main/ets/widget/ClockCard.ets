@Entry
@Component
struct ClockCard {
  build() {
    FormLink({ action: 'router', abilityName: 'EntryAbility' }) {
      Column({ space: 5 }) {
        TextClock()
          .format('HH:mm')
          .fontSize(34)
          .fontWeight(FontWeight.Bold)
          .fontColor('#ffe0aa')
        Text('翻页时钟.Xi')
          .fontSize(12)
          .fontColor('#dbc4a5')
      }
      .justifyContent(FlexAlign.Center)
      .height('100%')
      .width('100%')
      .backgroundColor('#251c16')
    }
    .height('100%')
    .width('100%')
  }
}
